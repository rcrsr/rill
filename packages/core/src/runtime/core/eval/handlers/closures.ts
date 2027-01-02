/**
 * Closure, host function, method, and invocation evaluation.
 * @internal
 */

import { releaseStreamAfterHalt } from '../../types/constructors.js';
import type {
  SourceLocation,
  SourceSpan,
  ExpressionNode,
  SpreadArgNode,
} from '../../../../types.js';
import {
  RillError,
  RuntimeError,
  codeBlockShape,
  readsPipeValue,
} from '../../../../types.js';
import type {
  RillCallable,
  ScriptCallable,
  ApplicationCallable,
  RillParam,
} from '../../callable.js';
import {
  declaredParams,
  isCallable,
  marshalArgs,
  normalizeHostResult,
} from '../../callable.js';
import { markExtensionThrow } from '../../extension-throw.js';
import type { RuntimeContext } from '../../types/runtime.js';
import { createChildContext } from '../../context.js';
import type {
  RillValue,
  RillStream,
  TypeStructure,
} from '../../types/structures.js';
import { inferType } from '../../types/registrations.js';
import { isStream } from '../../types/guards.js';
import {
  structureMatches,
  formatStructure,
  gateTypeMismatch,
} from '../../types/operations.js';
import { isInternalFn, notifyActivity } from '../../activity.js';
import { rejectHeldEntries } from '../../types/held-block.js';
import { ControlSignal, YieldSignal } from '../../signals.js';
import type { EvalState } from '../state.js';
import { haltSlowPath } from './access.js';
import {
  appendTraceFrame,
  getStatus,
  hasStatusSidecar,
} from '../../types/status.js';
import {
  ArgumentsBinder,
  CallableInvocationStrategy,
  activeStreamContexts,
} from '../invocation/index.js';
import type { BoundArguments } from '../invocation/index.js';
import {
  throwTypeHalt,
  throwCatchableHostHalt,
  throwFatalHostHalt,
  makeUnhandledHostThrowInvalid,
  fillHostShape,
  RuntimeHaltSignal,
} from '../../types/halt.js';
import { createTraceFrame, TRACE_KINDS } from '../../types/trace.js';
import { ERROR_IDS, ERROR_ATOMS } from '../../../../error-registry.js';
import {
  getFilterResolver,
  getInFlightTransforms,
  inheritPolicyState,
} from '../../policy/registry.js';
import { applyTransforms } from '../../policy/transforms.js';
import {
  bindCallingExtension,
  getExtensionIdentity,
  propagateExtensionIdentity,
} from '../../policy/identity.js';
import type { DispatchContext } from '../../types/runtime.js';
import {
  argDeclaredAt,
  declarationOf,
  setArgsDeclared,
  copyArgsDeclared,
  setPipe,
  transferArgsDeclared,
} from '../../types/declared.js';
import { checkAborted, maybeYield, DEFAULT_MAX_ITERATIONS } from '../shared.js';
import { evaluateExpression, evaluateExpressionCarried } from './core.js';
import { evaluateArgument } from './literals.js';
import { isPipeParam } from '../../types/fn-params.js';
import { evaluateBodyExpression } from './control-flow.js';
import { assertType } from './types.js';
import {
  trackStream,
  invokeStreamClosure,
} from '../invocation/stream-closures.js';

// ============================================================
// CLOSURE-SKIPPING PIPE-RULE SCANNER
// ============================================================

/**
 * Returns true when any bare `$` pipe placeholder (VariableNode with
 * isPipeVar === true) exists in the argument list, NOT counting occurrences
 * inside ClosureNode bodies (`|params| body`).
 *
 * Delegates to the shared pipe-value walker in `written` mode, which stops
 * at closure, block, and later-pipe-target boundaries because `$` inside
 * them is late-bound and does not affect the outer pipe-binding decision.
 *
 * Implements the unified pipe-rule scanner.
 *
 * SCOPE: host and script call targets (HostCall and ClosureCall) — PipeInvoke
 * and MethodCall are intentionally excluded.
 *
 *   - PipeInvoke (`$fn -> $arg`): the `input` parameter IS the piped value.
 *     The callable is invoked with the piped value bound to its first
 *     parameter directly; there is no args array ambiguity, so the scanner
 *     adds no value.
 *
 *   - MethodCall (`value.method(args)`): the receiver IS the piped value.
 *     The method target already binds the piped value as the implicit
 *     receiver; scanning the argument list for `$` would be incorrect.
 *
 * Deferral is intentional. A spec amendment is required before applying
 * scanner logic to PipeInvoke or MethodCall node types.
 */
export function hasTopLevelDollarInAST(
  args: readonly (ExpressionNode | SpreadArgNode)[]
): boolean {
  // A whole-argument block converts to a function of its own params, so the
  // `$` it reads is not the caller's.
  return args.some(
    (arg) => codeBlockShape(arg) === undefined && readsPipeValue(arg, 'written')
  );
}

/**
 * Format a source location into `file:line:col` form for trace frame `site`.
 * Mirrors the internal `formatSite` logic from `types/halt.ts`.
 */
export function formatCallSite(
  location: SourceLocation | undefined,
  sourceId: string | undefined
): string {
  if (location === undefined) {
    return sourceId ?? '<unknown>';
  }
  const file = sourceId ?? '<script>';
  return `${file}:${location.line}:${location.column}`;
}

/**
 * Module-level singleton argument binder. Stateless, so a single instance
 * is reused across every evaluator instance rather than allocated per call.
 */
export const argumentsBinder = new ArgumentsBinder();

/**
 * Get or create the cached invocation strategy for an EvalState. Closes over
 * `s` (not `this`) so ctx is always read from the owning evaluator's current
 * state, including reassignment during nested script-callable execution.
 * Cached on `s.invocationStrategy` to avoid reallocating the strategy plus
 * its two closures on every call-site invocation.
 */
/**
 * Args array whose declarations the next dispatched call should inherit.
 * The strategy rebuilds the args array from a bound map, so the sidecar
 * cannot follow it; invokeCallable sets this just before `invoke` and the
 * caller below consumes it synchronously, before any await.
 * `CallableInvocationStrategy.invoke` must therefore not await before it
 * calls the caller callback, or another call could overwrite this slot.
 */
let pendingArgsSource: readonly (RillValue | undefined)[] | undefined;

function getInvocationStrategy(s: EvalState): CallableInvocationStrategy {
  if (s.invocationStrategy) return s.invocationStrategy;
  const strategy = new CallableInvocationStrategy(
    () => s.ctx,
    argumentsBinder,
    (
      callable: RillCallable,
      args: (RillValue | undefined)[],
      location: SourceLocation | undefined,
      functionName?: string
    ) => {
      const source = pendingArgsSource;
      pendingArgsSource = undefined;
      if (source !== undefined) copyArgsDeclared(source, args);
      if (callable.kind === 'script') {
        return invokeScriptCallable(s, callable, args, location);
      }
      return invokeFnCallable(s, callable, args, location, functionName);
    }
  );
  s.invocationStrategy = strategy;
  return strategy;
}

/**
 * Bind spread-containing call-site arguments to a callable's parameter list,
 * in parameter-declaration order. Wraps `argumentsBinder.bind` and the
 * subsequent `params.map(p => bound.params.get(p.name))` projection shared by
 * every spread-binding call site. `undefined` holes are preserved rather than
 * asserted away: `marshalArgs` (see callable.ts) already treats a missing
 * positional value as "use default".
 */
export async function bindOrdered(
  s: EvalState,
  callable: RillCallable,
  node: { args: (ExpressionNode | SpreadArgNode)[]; span: SourceSpan },
  pipeInput: RillValue | undefined
): Promise<(RillValue | undefined)[]> {
  // A spread expression is a value, not an argument: it never converts.
  const spreadExprs = new Set<ExpressionNode>();
  for (const arg of node.args) {
    if (arg.type === 'SpreadArg') spreadExprs.add(arg.expression);
  }
  const bound = await argumentsBinder.bind(
    node.args,
    callable,
    pipeInput,
    async (expr) =>
      spreadExprs.has(expr)
        ? evaluateExpression(s, expr)
        : (await evaluateArgument(s, expr)).value,
    node.span.start,
    s.ctx.sourceId
  );
  return declaredParams(callable, undefined, node.span.start).map((p) =>
    bound.params.get(p.name)
  );
}

/** Evaluate argument expressions, preserving the current pipeValue. */
export async function evaluateArgs(
  s: EvalState,
  argExprs: (ExpressionNode | SpreadArgNode)[]
): Promise<RillValue[]> {
  const savedPipeValue = s.ctx.pipeValue;
  const args: RillValue[] = [];
  const declared: (TypeStructure | undefined)[] = [];
  const sourceId = s.ctx.sourceId;
  try {
    for (const arg of argExprs) {
      const isSpread = arg.type === 'SpreadArg';
      const expr = isSpread ? arg.expression : arg;
      const carried = isSpread
        ? await evaluateExpressionCarried(s, expr)
        : await evaluateArgument(s, expr);
      const evaluated = carried.value;
      let gated: RillValue;
      if (hasStatusSidecar(evaluated)) {
        gated = haltSlowPath(
          evaluated,
          isSpread ? '...' : 'arg',
          expr,
          sourceId
        );
      } else {
        gated = evaluated;
      }
      args.push(gated);
      // A spread argument takes its own type.
      declared.push(isSpread ? undefined : carried.declared);
    }
    setArgsDeclared(args, declared);
    return args;
  } finally {
    // Restore pipeValue on every exit path. When an argument expression
    // throws (e.g. a nested pipe chain halts before a surrounding `??`),
    // the intermediate value must not be left leaked in ctx.pipeValue.
    s.ctx.pipeValue = savedPipeValue;
  }
}

/** Dispatch by kind, without frame enrichment. */
function dispatchByKind(
  s: EvalState,
  callable: RillCallable,
  args: (RillValue | undefined)[],
  callLocation?: SourceLocation,
  functionName?: string
): Promise<RillValue> {
  return callable.kind === 'script'
    ? invokeScriptCallable(s, callable, args, callLocation)
    : invokeFnCallable(s, callable, args, callLocation, functionName);
}

/**
 * Invoke any callable; dispatches by kind.
 *
 * All three call syntaxes (`$obj.method()`, `hostCall()`,
 * `receiver.method`) funnel here, which is why the policy filter runs at
 * this one site: filtering anywhere else would leave the other syntaxes
 * unsanitized.
 *
 * `internal: true` skips both the filter and frame enrichment. It is how
 * policy transforms are dispatched, so a transform is not itself
 * re-filtered on the way in.
 *
 * When a filter resolver is configured and the callable carries an
 * extension identity, callables reachable from the (post-out()) result
 * inherit that identity, so a method returning a sub-client stays inside
 * policy. This keys on identity, not on a non-null filter: a policed
 * extension with no rule for the method resolves to a null filter yet its
 * results must still be branded.
 */
export async function invokeCallable(
  s: EvalState,
  callable: RillCallable,
  args: (RillValue | undefined)[],
  callLocation?: SourceLocation,
  functionName?: string,
  internal?: boolean
): Promise<RillValue> {
  checkAborted(s);

  s.ctx.callDepth.value++;
  const inFlight = s.ctx.callsInFlight;
  inFlight.value++;

  try {
    if (s.ctx.callDepth.value > s.ctx.maxCallDepth) {
      throwFatalHostHalt(
        {
          location: callLocation,
          sourceId: s.ctx.sourceId,
          fn: 'invokeCallable',
        },
        ERROR_ATOMS[ERROR_IDS.RILL_R010],
        `Call depth exceeded ${s.ctx.maxCallDepth}`,
        { limit: s.ctx.maxCallDepth, depth: s.ctx.callDepth.value }
      );
    }

    // Concurrent branches fork callDepth, so depth alone cannot bound the
    // calls alive at once. The in-flight cell is shared run-wide and latches
    // so every sibling still unwinding also halts, until the count drains.
    const inFlightCeiling = s.ctx.maxCallDepth + DEFAULT_MAX_ITERATIONS;
    if (inFlight.tripped || inFlight.value > inFlightCeiling) {
      inFlight.tripped = true;
      throwFatalHostHalt(
        {
          location: callLocation,
          sourceId: s.ctx.sourceId,
          fn: 'invokeCallable',
        },
        ERROR_ATOMS[ERROR_IDS.RILL_R010],
        `Calls in flight exceeded ${inFlightCeiling}`,
        {
          limit: inFlightCeiling,
          inFlight: inFlight.value,
          maxCallDepth: s.ctx.maxCallDepth,
        }
      );
    }

    // Yield one microtask so every call level resumes on a fresh native
    // stack. A recursion path with no suspension point between levels (a
    // dict-bound property closure re-reading its own field, for one) would
    // otherwise grow the JS stack in lockstep with call depth and overflow
    // with a raw RangeError before the depth ceiling above can fire.
    // The macrotask yield sits inside the try, after the counts rise and both
    // ceilings are checked, so the finally unwinds the counts if a halt
    // follows it.
    const yielded = maybeYield(s);
    if (yielded) await yielded;
    await Promise.resolve();

    if (internal === true) {
      const internalResult = await dispatchByKind(
        s,
        callable,
        args,
        callLocation,
        functionName
      );
      if (isStream(internalResult)) {
        trackStream(s, internalResult);
      }
      return internalResult;
    }

    // `functionName` carries the resolved path and is passed for diagnostics
    // only. The resolver keys on the callable's own identity — see
    // core/policy/identity.ts.
    const resolver = getFilterResolver(s.ctx);
    const filter = resolver?.(callable, functionName, s.ctx) ?? null;

    const haltSite = {
      location: callLocation,
      sourceId: s.ctx.sourceId,
      fn: 'invokeCallable',
    };

    let effectiveArgs = args;
    if (filter !== null) {
      if (filter.access === 'deny') {
        const path = functionName ?? 'callable';
        throwCatchableHostHalt(
          haltSite,
          ERROR_ATOMS[ERROR_IDS.RILL_R088],
          `Call to ${path} denied by policy`,
          { path }
        );
      }

      // in() rewrites the first argument. That is where a piped value
      // lands, but it is deliberately not restricted to piped calls:
      // $kb.search("q") must be sanitized the same as "q" -> $kb.search(),
      // or dropping the pipe is a one-edit bypass. A zero-argument call
      // has no first argument, and synthesizing one would change arity.
      if (filter.inTransforms.length > 0 && args.length > 0) {
        const piped = await applyTransforms(
          filter.inTransforms,
          args[0],
          (transform, value) =>
            invokeCallable(
              s,
              transform,
              [value],
              callLocation,
              undefined,
              true
            ),
          getInFlightTransforms(s.ctx),
          haltSite
        );
        effectiveArgs = [piped, ...args.slice(1)];
        // The transformed first argument takes its own type.
        setArgsDeclared(
          effectiveArgs,
          effectiveArgs.map((_, i) =>
            i === 0 ? undefined : argDeclaredAt(args, i)
          )
        );
      }
    }

    let result: RillValue;
    if (callLocation) {
      // Route through invocationStrategy.invoke — single frame-enrichment site.
      const bound: BoundArguments = {
        params: new Map(
          effectiveArgs.map((v, i): [string, RillValue | undefined] => [
            String(i),
            v,
          ])
        ),
      };
      pendingArgsSource = effectiveArgs;
      const invoking = getInvocationStrategy(s).invoke(
        callable,
        bound,
        callLocation,
        functionName
      );
      pendingArgsSource = undefined;
      result = await invoking;
    } else {
      // No call-site location: dispatch directly without a frame.
      result = await dispatchByKind(
        s,
        callable,
        effectiveArgs,
        callLocation,
        functionName
      );
    }

    // out() runs before trackStream so the tracked value is the transformed
    // one, not the raw return the transform was meant to replace.
    if (filter !== null && filter.outTransforms.length > 0) {
      result = await applyTransforms(
        filter.outTransforms,
        result,
        (transform, value) =>
          invokeCallable(s, transform, [value], callLocation, undefined, true),
        getInFlightTransforms(s.ctx),
        haltSite
      );
    }

    if (resolver !== undefined) {
      const identity = getExtensionIdentity(callable);
      // The skip trusts the resolver's extension-level answer.
      if (
        identity !== undefined &&
        resolver.policesExtension?.(identity.extension) !== false
      ) {
        propagateExtensionIdentity(
          callable,
          result,
          createHostRegisteredCheck(s.ctx)
        );
      }
    }

    if (isStream(result)) {
      trackStream(s, result);
    }
    return result;
  } finally {
    s.ctx.callDepth.value--;
    inFlight.value--;
    if (inFlight.value === 0) inFlight.tripped = false;
  }
}

/**
 * Set of registered function values per function table. Keyed on the table,
 * which child contexts share, so it is built once per root context and
 * rebuilt only if the table's size changes.
 */
const hostFunctionTables = new WeakMap<
  object,
  { size: number; table: Set<unknown> }
>();

/** Predicate for callables the host registered directly as `functions`. */
export function createHostRegisteredCheck(
  ctx: DispatchContext
): (callable: RillCallable) => boolean {
  return (callable) => {
    let cached = hostFunctionTables.get(ctx.functions);
    if (cached === undefined || cached.size !== ctx.functions.size) {
      cached = {
        size: ctx.functions.size,
        table: new Set(ctx.functions.values()),
      };
      hostFunctionTables.set(ctx.functions, cached);
    }
    return cached.table.has(callable);
  };
}

/**
 * Context to hand a native function. A policed extension method gets a
 * child of the script's context, bound to its identity, so a callable it
 * passes to a script callback can be branded. The child shares the
 * script's variables. Every other function gets the context itself.
 */
function contextForNative(
  s: EvalState,
  callable: ApplicationCallable
): RuntimeContext {
  const identity = getExtensionIdentity(callable);
  if (identity === undefined) return s.ctx;
  const resolver = getFilterResolver(s.ctx);
  if (
    resolver === undefined ||
    resolver.policesExtension?.(identity.extension) === false
  ) {
    return s.ctx;
  }
  const ctx = createChildContext(s.ctx, {
    variables: s.ctx.variables,
    variableTypes: s.ctx.variableTypes,
    declaredLocks: s.ctx.declaredLocks,
  });
  bindCallingExtension(ctx, identity);
  return ctx;
}

/** Invoke an application callable (native function). */
async function invokeFnCallable(
  s: EvalState,
  callable: ApplicationCallable,
  args: (RillValue | undefined)[],
  callLocation?: SourceLocation,
  functionName = 'callable'
): Promise<RillValue> {
  if (s.ctx.isDisposed()) {
    return s.ctx.createDisposedResult();
  }

  const fnArgs = marshalArgs(args, callable.params, {
    functionName,
    location: callLocation,
  });
  transferArgsDeclared(args, fnArgs);

  // A host function takes values; a collection argument that holds a block
  // has none to give. Built-ins are internal and gate their own arguments.
  if (!isInternalFn(callable.fn)) {
    const site = {
      location: callLocation,
      sourceId: s.ctx.sourceId,
      fn: functionName,
    };
    for (const value of Object.values(fnArgs)) {
      rejectHeldEntries(value, functionName, site, 'deep');
    }
  }

  let result: RillValue;
  try {
    // Sync host-fn throws and rejected dispatch promises must reach the same
    // catch: the raw builder call, the Promise wrapping, and the inflight
    // tracking all live inside this try so a synchronous host throw enters
    // the same enrichment/reshape path as an async rejection.
    const raw = callable.fn(
      fnArgs,
      contextForNative(s, callable),
      callLocation
    );
    const dispatchPromise = raw instanceof Promise ? raw : Promise.resolve(raw);
    s.ctx.trackInflight(dispatchPromise);
    result = await dispatchPromise;
    result = normalizeHostResult(result, functionName, callLocation);
    if (!isInternalFn(callable.fn)) notifyActivity(s.ctx.activityListeners);
  } catch (e) {
    // Enrichment site 1: extension-dispatch boundary.
    return reshapeHostThrow(e, callLocation, s.ctx.sourceId, functionName);
  }

  return result;
}

/**
 * Reshape a throw from a native function dispatch host boundary into the
 * shared `#R999` invalid value, or re-throw per the host-boundary contract.
 * Tags every thrown value as extension-originated first, then either
 * enriches a `RuntimeHaltSignal` or an unmigrated location-less
 * `RuntimeError` with call-site metadata, lets every other `RillError` and
 * every `ControlSignal` propagate unconverted, and materializes anything
 * else (a raw `Error`, a non-object throw) as a `#R999` invalid so it never
 * escapes `execute()` raw. A stream's `resolve()` throw is not passed
 * through this function; it propagates unreshaped from `invokeStream`.
 */
function reshapeHostThrow(
  e: unknown,
  callLocation: SourceLocation | undefined,
  sourceId: string | undefined,
  functionName: string
): RillValue {
  markExtensionThrow(e);

  // Control-flow signals (break/return/yield) are not halts; re-throw
  // uniformly via the ControlSignal base class so every subclass —
  // including future ones — passes through unconverted.
  if (e instanceof ControlSignal) {
    throw e;
  }

  if (e instanceof RuntimeHaltSignal) {
    // Genuine host-fn dispatch boundary: `callable.fn` is the native
    // function object registered by the host/extension, so `host` is the
    // correct origin kind here.
    const enriched = appendTraceFrame(
      fillHostShape(e.value, { location: callLocation }),
      createTraceFrame({
        site: formatCallSite(callLocation, sourceId),
        kind: TRACE_KINDS.HOST,
        fn: functionName,
      })
    );
    const newSignal = new RuntimeHaltSignal(enriched, e.catchable);
    markExtensionThrow(newSignal);
    throw newSignal;
  }
  if (e instanceof RuntimeError && !e.location && callLocation) {
    // Extensions that throw RuntimeError without a location lose call-site
    // attribution at the host boundary. Rewrap with the call-site span so
    // host-visible error metadata stays consistent across migrated and
    // unmigrated throw sites.
    const span: SourceSpan = { start: callLocation, end: callLocation };
    // oxlint-disable-next-line rill/no-new-runtime-error -- re-wraps an extension-thrown RuntimeError with the call-site location; the extension chose the class
    const enriched = new RuntimeError(
      e.errorId,
      e.toData().message,
      callLocation,
      e.context ? { ...e.context } : undefined,
      span,
      e.sourceId
    );
    markExtensionThrow(enriched);
    throw enriched;
  }

  // Any other RillError (a RuntimeError that already carries a location,
  // TimeoutError, ParseError, LexerError) carries its own halt contract;
  // propagate unchanged.
  if (e instanceof RillError) {
    throw e;
  }

  // Everything else — a non-RillError `Error` thrown synchronously or via
  // a rejected dispatch promise, or a non-object throw (`throw null`,
  // `throw "str"`) that `markExtensionThrow`'s WeakSet cannot tag —
  // materializes here as a `#R999` invalid value instead of escaping
  // raw. Returned (not thrown) so the call resolves normally, matching
  // the reshape-by-value contract at the script's top-level boundary.
  return makeUnhandledHostThrowInvalid(
    {
      location: callLocation,
      sourceId,
      fn: functionName,
    },
    e
  );
}

/** Create closure execution context with defining scope as parent. */
export function createCallableContext(
  s: EvalState,
  callable: ScriptCallable
): RuntimeContext {
  const firstParam = callable.params[0];
  const hasExplicitParams =
    firstParam !== undefined && !isPipeParam(firstParam.name);

  const defScope = callable.definingScope;
  const callableCtx: RuntimeContext = {
    ...s.ctx,
    parent: defScope,
    variables: new Map(),
    variableTypes: new Map(),
    declaredLocks: new Set(),
    pipeValue: hasExplicitParams ? null : s.ctx.pipeValue,
    pipeDeclared: hasExplicitParams ? undefined : s.ctx.pipeDeclared,
    sourceId: defScope.sourceId ?? s.ctx.sourceId,
    sourceText: defScope.sourceText ?? s.ctx.sourceText,
  };
  // This context is spread from the caller's rather than built by
  // createChildContext, so it gets no policy binding from there. Without
  // this, every call made from inside a closure body would dispatch
  // unfiltered, and seq/fan/filter/fold bodies all run through here.
  inheritPolicyState(s.ctx, callableCtx);
  return callableCtx;
}

/**
 * Record each bound parameter's declared type on the callable context. A
 * param's declaration is its parameter type unless that is `any` or absent,
 * else the argument's carried type. Named params lock in `variableTypes`; the
 * `$` param sets the pipe slot. Params with no declaration are left alone, so
 * they keep locking to the inferred structure on first capture.
 */
export function bindParamDeclarations(
  callableCtx: RuntimeContext,
  params: readonly RillParam[],
  args: readonly (RillValue | undefined)[]
): void {
  for (let i = 0; i < params.length; i++) {
    const param = params[i];
    if (param === undefined) continue;
    const arg = args[i];
    const declared =
      declarationOf(param.type) ??
      (arg !== undefined ? argDeclaredAt(args, i) : undefined);
    if (declared === undefined) continue;
    if (isPipeParam(param.name)) {
      if (callableCtx.variables.has(param.name)) {
        setPipe(callableCtx, callableCtx.pipeValue, declared);
      }
    } else if (callableCtx.variables.has(param.name)) {
      callableCtx.variableTypes.set(param.name, declared);
      callableCtx.declaredLocks.add(param.name);
    }
  }
}

/** Push chunk to active stream channel, or throw YieldSignal if not streaming. */
export function evaluateYield(
  s: EvalState,
  value: RillValue,
  location?: SourceLocation
): never | Promise<void> {
  if (s.activeStreamChunkType !== null) {
    if (!structureMatches(value, s.activeStreamChunkType)) {
      const expected = formatStructure(s.activeStreamChunkType);
      const actual = inferType(value);
      const site = {
        location,
        sourceId: s.ctx.sourceId,
        fn: 'yield',
      };
      gateTypeMismatch(value, s.activeStreamChunkType, site);
      throwTypeHalt(
        site,
        'TYPE_MISMATCH',
        `Yielded value type mismatch: expected ${expected}, got ${actual}`,
        'runtime',
        { expected, actual }
      );
    }
  }

  if (s.activeStreamChannel) {
    return s.activeStreamChannel.push(value);
  }
  let searchCtx: RuntimeContext | undefined = s.ctx;
  while (searchCtx !== undefined) {
    const streamCtx = activeStreamContexts.get(searchCtx);
    if (streamCtx !== undefined) {
      if (streamCtx.chunkType !== null) {
        if (!structureMatches(value, streamCtx.chunkType)) {
          const expected = formatStructure(streamCtx.chunkType);
          const actual = inferType(value);
          const site = { location, sourceId: s.ctx.sourceId, fn: 'yield' };
          gateTypeMismatch(value, streamCtx.chunkType, site);
          throwTypeHalt(
            site,
            'TYPE_MISMATCH',
            `Yielded value type mismatch: expected ${expected}, got ${actual}`,
            'runtime',
            { expected, actual }
          );
        }
      }
      return streamCtx.channel.push(value);
    }
    searchCtx = searchCtx.parent;
  }
  throw new YieldSignal(value);
}

/** Invoke script callable; dispatches stream closures to stream-closures.ts. */
export function invokeScriptCallable(
  s: EvalState,
  callable: ScriptCallable,
  args: (RillValue | undefined)[],
  callLocation?: SourceLocation
): Promise<RillValue> {
  if (callable.returnType.structure.kind === 'stream') {
    return invokeStreamClosure(s, callable, args, callLocation);
  }
  return invokeRegularScriptCallable(s, callable, args, callLocation);
}

/**
 * Build the halt a script-callable boundary rethrows: `value` with a trace
 * frame recording the boundary, tagged as extension-originated. The frame
 * kind is `access`, the kind used where a halt propagates across a non-host
 * runtime boundary.
 */
export function haltWithTraceFrame(
  halt: RuntimeHaltSignal,
  value: RillValue,
  location: SourceLocation | undefined,
  sourceId: string | undefined,
  fn: string
): RuntimeHaltSignal {
  const enriched = appendTraceFrame(
    value,
    createTraceFrame({
      site: formatCallSite(location, sourceId),
      kind: TRACE_KINDS.ACCESS,
      fn,
    })
  );
  const signal = new RuntimeHaltSignal(enriched, halt.catchable);
  markExtensionThrow(signal);
  return signal;
}

async function invokeRegularScriptCallable(
  s: EvalState,
  callable: ScriptCallable,
  args: (RillValue | undefined)[],
  callLocation?: SourceLocation
): Promise<RillValue> {
  const callableCtx = createCallableContext(s, callable);

  const params = callable.params;
  const only = params[0];
  const onlyArg = args[0];
  if (
    params.length === 1 &&
    args.length === 1 &&
    onlyArg !== undefined &&
    only !== undefined &&
    only.type === undefined
  ) {
    callableCtx.variables.set(only.name, onlyArg);
    if (isPipeParam(only.name)) {
      setPipe(callableCtx, onlyArg, undefined);
    }
    bindParamDeclarations(callableCtx, params, args);
  } else {
    const record = marshalArgs(args, params, {
      functionName: '<anonymous>',
      location: callLocation,
    });
    const syncsPipe = only !== undefined && isPipeParam(only.name);
    for (const [name, value] of Object.entries(record)) {
      callableCtx.variables.set(name, value);
      if (syncsPipe && isPipeParam(name)) {
        setPipe(callableCtx, value, undefined);
      }
    }
    bindParamDeclarations(callableCtx, params, args);
  }
  if (callable.body.type === 'Block' && callable.body.statements.length === 0) {
    throwFatalHostHalt(
      {
        location: callLocation,
        sourceId: s.ctx.sourceId,
        fn: 'invokeRegularScriptCallable',
      },
      ERROR_ATOMS[ERROR_IDS.RILL_R043],
      'Function body produced no value',
      { context: 'Function body' }
    );
  }
  const savedCtx = s.ctx;
  s.ctx = callableCtx;
  try {
    const result = await evaluateBodyExpression(s, callable.body);
    if (callable.returnType.typeName !== 'any') {
      assertType(s, result, callable.returnType.structure, callLocation);
    }
    return result;
  } catch (e) {
    // Enrichment site 2: script-callable boundary.
    // Tag every thrown value as extension-originated first, then enrich
    // RuntimeHaltSignal payloads with a trace frame recording this call
    // boundary. `evaluateBodyExpression` here runs a script-authored
    // closure body, not a host/extension function, so the origin is
    // `access` (the existing kind used elsewhere for propagating a halt
    // across a non-host runtime boundary, e.g. the nested-invalid halt in
    // `protocols/shared.ts`) rather than `host`.
    markExtensionThrow(e);
    if (e instanceof RuntimeHaltSignal) {
      throw haltWithTraceFrame(
        e,
        fillHostShape(e.value, {
          sourceId: callableCtx.sourceId,
          // sourceText travels with sourceId: filled together or not at all.
          contextExtras:
            callableCtx.sourceId !== undefined &&
            callableCtx.sourceId !== '' &&
            callableCtx.sourceText !== undefined &&
            callableCtx.sourceText !== ''
              ? { sourceText: callableCtx.sourceText }
              : undefined,
        }),
        callLocation,
        callableCtx.sourceId,
        'invokeRegularScriptCallable'
      );
    }
    // Restore sourceId on RillError instances that escaped without one.
    // RuntimeError throws that bypass the halt builders still need sourceId
    // enriched at this boundary so host callers observe the documented
    // sourceId contract.
    if (
      e instanceof RillError &&
      (e.sourceId === undefined || e.sourceId === '') &&
      callableCtx.sourceId !== undefined &&
      callableCtx.sourceId !== ''
    ) {
      // Enrich on a fresh clone; never mutate the caught error's context in
      // place. That object may be shared with a rewrapped copy, so an
      // in-place `e.context` mutation would bleed sourceText across errors.
      const enriched = e.withContext(
        callableCtx.sourceText !== undefined && callableCtx.sourceText !== ''
          ? { sourceText: callableCtx.sourceText }
          : {}
      );
      // The clone is fresh and unshared, so setting sourceId on it is safe.
      Object.defineProperty(enriched, 'sourceId', {
        value: callableCtx.sourceId,
      });
      throw enriched;
    }
    throw e;
  } finally {
    s.ctx = savedCtx;
  }
}

/**
 * Drain stream and return its resolution value. A halt while draining or
 * resolving releases the stream, as the collection operators do.
 */
export async function invokeStream(
  s: EvalState,
  stream: RillStream,
  callLocation?: SourceLocation
): Promise<RillValue> {
  try {
    return await drainStream(s, stream, callLocation);
  } catch (e) {
    // The dispose hook runs once however often it is called.
    releaseStreamAfterHalt(stream, {
      sourceId: s.ctx.sourceId,
      fn: 'invokeStream',
    });
    throw e;
  }
}

async function drainStream(
  s: EvalState,
  stream: RillStream,
  callLocation?: SourceLocation
): Promise<RillValue> {
  const resolveFn: unknown = Reflect.get(stream, '__rill_stream_resolve');
  if (typeof resolveFn !== 'function') {
    throwFatalHostHalt(
      { sourceId: s.ctx.sourceId, fn: 'invokeStream' },
      ERROR_ATOMS[ERROR_IDS.RILL_R002],
      'Stream has no resolve function'
    );
  }

  let current: RillStream = stream;
  while (!current.done) {
    const nextCallable = current['next'];
    if (!isCallable(nextCallable)) break;
    try {
      const next = await invokeCallable(s, nextCallable, []);
      if (typeof next !== 'object' || next === null || !isStream(next)) break;
      current = next;
    } catch (err) {
      // The one designated clean-end signal: `createRillStream`'s `next`
      // marks its context `{ alreadyConsumed: true }` when this exact
      // reference (or a stale prior step of it) was already driven to
      // completion by an earlier call - e.g. invoking `$s()` a second time,
      // or invoking it after `take`/`skip` already advanced the same
      // binding. That is idempotent, not a failure: fall through to
      // resolveFn() below. Every other throw - halts, control-flow signals
      // (break/return/yield), and ordinary JS errors from a buggy `.next`
      // callable (e.g. an extension bug) - is a genuine failure and
      // propagates rather than being swallowed as a silent stream end.
      if (
        err instanceof RillError &&
        err.context?.['alreadyConsumed'] === true
      ) {
        break;
      }
      // The same marker on a halt's status raw bag ends the stream cleanly.
      if (
        err instanceof RuntimeHaltSignal &&
        getStatus(err.value).raw['alreadyConsumed'] === true
      ) {
        break;
      }
      throw err;
    }
  }

  // A throw from `resolve()` itself is NOT reshaped here: it propagates as
  // a raw rejection exactly as before this validation was added (locked
  // by the streams language spec). Only the RESOLVED VALUE is validated
  // below — a resolve() that returns raw null/undefined/a
  // non-representable value must halt (RILL-R085) rather than leak into
  // `$s()`/`.len`.
  const resolution: unknown = await Reflect.apply(resolveFn, undefined, []);
  return normalizeHostResult(resolution, 'stream.resolve', callLocation);
}

// Moved evaluators stay importable from this module.
export {
  evaluateHostCall,
  evaluateClosureCall,
  evaluateClosureCallWithPipe,
  evaluatePipeInvoke,
} from './calls.js';
export { evaluateMethod, evaluateAnnotationAccess } from './methods.js';
