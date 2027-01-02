/**
 * Method call, postfix invocation, annotation reflection, and parameter
 * reflection evaluation.
 * @internal
 */

import type {
  MethodCallNode,
  InvokeNode,
  SourceLocation,
} from '../../../../types.js';
import type { ApplicationCallable } from '../../callable.js';
import {
  isCallable,
  isApplicationCallable,
  isPropertyCallable,
  marshalArgs,
} from '../../callable.js';
import type {
  RillValue,
  RillTypeValue,
  TypeStructure,
} from '../../types/structures.js';
import {
  argDeclaredAt,
  pipeDeclaredOf,
  setArgsDeclared,
  transferArgsDeclared,
} from '../../types/declared.js';
import { inferType, inferTypeName } from '../../types/registrations.js';
import { isTypeValue, isStream, isTuple } from '../../types/guards.js';
import { inferStructure } from '../../types/operations.js';
import { structureToTypeValue } from '../../values.js';
import type { EvalState } from '../state.js';
import { appendTraceFrame } from '../../types/status.js';
import {
  accessHaltGate,
  throwFatalHostHalt,
  RuntimeHaltSignal,
} from '../../types/halt.js';
import { createTraceFrame, TRACE_KINDS } from '../../types/trace.js';
import { ERROR_IDS, ERROR_ATOMS } from '../../../../error-registry.js';
import { getNodeLocation, checkAborted } from '../shared.js';
import {
  argumentsBinder,
  bindOrdered,
  evaluateArgs,
  formatCallSite,
  invokeCallable,
  invokeStream,
} from './closures.js';
import { resolveSelected } from './code-block.js';
import type { FieldLocation, FoundField } from './field-access.js';
import {
  computedFieldArgs,
  isComputedFieldReceiver,
  locateField,
  PARAMS_REMOVED_MESSAGE,
  readField,
} from './field-access.js';

/**
 * Call a built-in type method with the receiver prepended. Arguments go
 * through marshalArgs so arity and types are validated the same way for every
 * receiver; counts in arity errors exclude the receiver. The receiver's and
 * each argument's carried type ride the marshalled record to the method body.
 */
async function invokeTypeMethod(
  s: EvalState,
  node: MethodCallNode,
  method: ApplicationCallable,
  receiver: RillValue,
  args: readonly RillValue[],
  receiverDeclared: TypeStructure | undefined
): Promise<RillValue> {
  const callLocation = getNodeLocation(s, node);
  const callArgs: RillValue[] = [receiver, ...args];
  setArgsDeclared(callArgs, [
    receiverDeclared,
    ...args.map((_, i) => argDeclaredAt(args, i)),
  ]);
  const methodArgs = marshalArgs(callArgs, method.params, {
    functionName: node.name,
    location: callLocation,
    receiverOffset: 1,
  });
  transferArgsDeclared(callArgs, methodArgs);
  try {
    const result = method.fn(methodArgs, s.ctx, callLocation);
    return result instanceof Promise ? await result : result;
  } catch (e) {
    // Enrichment site: type-method boundary. `method.fn` is a built-in type
    // method (host-registered `RillFunction`), so `host` is the correct
    // origin kind here.
    if (e instanceof RuntimeHaltSignal) {
      // A fatal rejection of an invalid receiver raises the held halt instead.
      if (!e.catchable) {
        accessHaltGate(receiver, {
          location: callLocation,
          sourceId: s.ctx.sourceId,
          fn: node.name,
        });
      }
      const enriched = appendTraceFrame(
        e.value,
        createTraceFrame({
          site: formatCallSite(callLocation, s.ctx.sourceId),
          kind: TRACE_KINDS.HOST,
          fn: node.name,
        })
      );
      throw new RuntimeHaltSignal(enriched, e.catchable);
    }
    throw e;
  }
}

/**
 * Entry a method dict holds under `name`. A script supplies the name, so only
 * own properties count: `toString` or `__proto__` must miss like any other
 * unknown name.
 */
function ownMethod(
  dict: Readonly<Record<string, RillValue>>,
  name: string
): RillValue | undefined {
  return Object.hasOwn(dict, name) ? dict[name] : undefined;
}

/** Built-in method `name` of the type `typeName`, if that type defines one. */
export function findTypeMethod(
  s: EvalState,
  typeName: string,
  name: string
): RillValue | undefined {
  const dict = s.ctx.typeMethodDicts.get(typeName);
  return dict === undefined ? undefined : ownMethod(dict, name);
}

/**
 * Own field a method-call node names on a dict, ordered, or stream receiver, located
 * by locateField. Other receivers carry no own fields.
 */
function locateMethodOwnField(
  receiver: RillValue,
  name: string
): FieldLocation | undefined {
  return isComputedFieldReceiver(receiver)
    ? locateField(receiver, name)
    : undefined;
}

/**
 * The located field when a method-call node is a plain own-field read: no type
 * method of that name, no parens or args, and the own field is not callable.
 * Mirrors the resolution order of evaluateMethod without evaluating anything.
 */
export function locateOwnFieldRead(
  s: EvalState,
  node: MethodCallNode | InvokeNode,
  receiver: RillValue
): FoundField | undefined {
  if (node.type === 'Invoke') return undefined;
  if (node.hasParens || node.args.length > 0) return undefined;
  if (isCallable(receiver) || isTypeValue(receiver)) return undefined;
  const typeMethod = findTypeMethod(s, inferType(receiver), node.name);
  if (typeMethod !== undefined && isApplicationCallable(typeMethod)) {
    return undefined;
  }
  const located = locateMethodOwnField(receiver, node.name);
  return located !== undefined && located.found && !isCallable(located.value)
    ? located
    : undefined;
}

/**
 * Evaluate method call on receiver: value.method(args). `declared` is the type
 * the receiver carries, handed to built-in type methods that gate on it.
 * `missRecovers` is true when `??` recovers a missing field or method here, so
 * an invalid receiver reports the miss rather than its held halt.
 */
export async function evaluateMethod(
  s: EvalState,
  node: MethodCallNode | InvokeNode,
  receiver: RillValue,
  declared?: TypeStructure,
  missRecovers = false
): Promise<RillValue> {
  checkAborted(s, node);

  if (node.type === 'Invoke') {
    return evaluateInvoke(s, node, receiver);
  }
  if (isCallable(receiver) && node.name === 'params') {
    throwFatalHostHalt(
      {
        location: getNodeLocation(s, node),
        sourceId: s.ctx.sourceId,
        fn: 'evaluateMethod',
      },
      ERROR_ATOMS[ERROR_IDS.RILL_R008],
      PARAMS_REMOVED_MESSAGE,
      { field: 'params' }
    );
  }
  if (isCallable(receiver)) {
    throwFatalHostHalt(
      {
        location: getNodeLocation(s, node),
        sourceId: s.ctx.sourceId,
        fn: 'evaluateMethod',
      },
      ERROR_ATOMS[ERROR_IDS.RILL_R003],
      `Method .${node.name} not available on callable (invoke with -> $() first)`,
      { methodName: node.name, receiverType: 'callable' }
    );
  }
  if (isTypeValue(receiver)) {
    const read = await readField(s, receiver, node.name, {
      allowMissing: true,
      location: getNodeLocation(s, node),
      fn: 'evaluateMethod',
    });
    if (read.value !== null) return read.value;
  }

  const args = await evaluateArgs(s, node.args);
  const typeName = inferType(receiver);
  const typeMethod = findTypeMethod(s, typeName, node.name);
  if (typeMethod !== undefined && isApplicationCallable(typeMethod)) {
    const result = await invokeTypeMethod(
      s,
      node,
      typeMethod,
      receiver,
      args,
      declared
    );
    // `.at` selects one entry of a list or tuple. A held block runs with the
    // enclosing `$`, as the bracket read does.
    if (node.name === 'at' && (Array.isArray(receiver) || isTuple(receiver))) {
      return (
        await resolveSelected(
          s,
          result,
          s.ctx.pipeValue,
          pipeDeclaredOf(s.ctx),
          getNodeLocation(s, node)
        )
      ).value;
    }
    return result;
  }
  // Locate the field once.
  const ownLocation = locateMethodOwnField(receiver, node.name);
  const ownField =
    ownLocation !== undefined && ownLocation.found
      ? ownLocation.value
      : undefined;
  if (ownField !== undefined && isCallable(ownField)) {
    const location = getNodeLocation(s, node);
    // A held block runs with the enclosing `$`. Written without parens it is
    // a selection and yields its result; with parens the result is called.
    const selected = await resolveSelected(
      s,
      ownField,
      s.ctx.pipeValue,
      pipeDeclaredOf(s.ctx),
      location
    );
    const isHostProperty =
      selected.value === ownField && isPropertyCallable(ownField);
    if (args.length === 0 && !node.hasParens && !isHostProperty) {
      return selected.value;
    }
    const callee = selected.value;
    if (!isCallable(callee)) {
      accessHaltGate(callee, {
        location,
        sourceId: s.ctx.sourceId,
        fn: 'evaluateMethod',
      });
      return throwFatalHostHalt(
        { location, sourceId: s.ctx.sourceId, fn: 'evaluateMethod' },
        ERROR_ATOMS[ERROR_IDS.RILL_R002],
        `'${node.name}' is not callable`,
        { name: node.name, actualType: inferType(callee) }
      );
    }
    return invokeCallable(
      s,
      callee,
      callee === ownField ? computedFieldArgs(callee, receiver, args) : args,
      location,
      node.name
    );
  }
  if (args.length === 0 && !node.hasParens) {
    if (ownField !== undefined) return ownField;
  }

  if (isTypeValue(receiver)) {
    return (
      await readField(s, receiver, node.name, {
        allowMissing: false,
        location: getNodeLocation(s, node),
        fn: 'evaluateMethod',
      })
    ).value;
  }
  if (!s.ctx.unvalidatedMethodReceivers.has(node.name)) {
    const supportedTypes: string[] = [];
    for (const [dictType, dict] of s.ctx.typeMethodDicts) {
      if (ownMethod(dict, node.name) !== undefined) {
        supportedTypes.push(dictType);
      }
    }
    if (supportedTypes.length > 0) {
      accessHaltGate(ownField ?? receiver, {
        location: getNodeLocation(s, node),
        sourceId: s.ctx.sourceId,
        fn: 'evaluateMethod',
      });
      throwFatalHostHalt(
        {
          location: getNodeLocation(s, node),
          sourceId: s.ctx.sourceId,
          fn: 'evaluateMethod',
        },
        ERROR_ATOMS[ERROR_IDS.RILL_R003],
        `Method '${node.name}' not supported on ${typeName}; supported: ${supportedTypes.join(', ')}`,
        { methodName: node.name, receiverType: typeName }
      );
    }
  } else {
    for (const [, dict] of s.ctx.typeMethodDicts) {
      const fallbackMethod = ownMethod(dict, node.name);
      if (
        fallbackMethod !== undefined &&
        isApplicationCallable(fallbackMethod)
      ) {
        return invokeTypeMethod(
          s,
          node,
          fallbackMethod,
          receiver,
          args,
          declared
        );
      }
    }
  }
  if (!missRecovers) {
    accessHaltGate(ownField ?? receiver, {
      location: getNodeLocation(s, node),
      sourceId: s.ctx.sourceId,
      fn: 'evaluateMethod',
    });
  }
  if (ownField === undefined && isComputedFieldReceiver(receiver)) {
    // A dict or ordered receiver with no field of this name at all (not merely a
    // non-callable one) routes through the same dict-field-access halt
    // used by `$d.bogus` (readField), so a literal-chain access
    // (`dict[a: 1].bogus`) and a variable access (`$d.bogus`) both halt
    // RILL_R009 instead of this generic unknown-method RILL_R007. A field
    // that DOES exist but is non-callable and was invoked with parens
    // (`$d.a(1)` where `a` is a plain number) still falls through to the
    // generic RILL_R007 below — that is a method-call shape error, not a
    // missing-field error. Non-dict receivers fall through unchanged too.
    return (
      await readField(s, receiver, node.name, {
        allowMissing: false,
        location: getNodeLocation(s, node),
        fn: 'evaluateMethod',
      })
    ).value;
  }
  return throwFatalHostHalt(
    {
      location: getNodeLocation(s, node),
      sourceId: s.ctx.sourceId,
      fn: 'evaluateMethod',
    },
    ERROR_ATOMS[ERROR_IDS.RILL_R007],
    `Unknown method: ${node.name} on type ${typeName}`,
    { methodName: node.name, typeName }
  );
}

/** Evaluate postfix invocation: expr(args). */
async function evaluateInvoke(
  s: EvalState,
  node: InvokeNode,
  receiver: RillValue
): Promise<RillValue> {
  if (isStream(receiver)) {
    return invokeStream(s, receiver, getNodeLocation(s, node));
  }
  if (!isCallable(receiver)) {
    accessHaltGate(receiver, {
      location: getNodeLocation(s, node),
      sourceId: s.ctx.sourceId,
      fn: 'evaluateInvoke',
    });
    throwFatalHostHalt(
      {
        location: getNodeLocation(s, node),
        sourceId: s.ctx.sourceId,
        fn: 'evaluateInvoke',
      },
      ERROR_ATOMS[ERROR_IDS.RILL_R002],
      `Cannot invoke non-callable value (got ${inferType(receiver)})`,
      { actualType: inferType(receiver) }
    );
  }

  if (argumentsBinder.hasSpread(node.args)) {
    const orderedArgs = await bindOrdered(
      s,
      receiver,
      node,
      s.ctx.pipeValue ?? undefined
    );
    return invokeCallable(s, receiver, orderedArgs, node.span.start);
  }
  const args = await evaluateArgs(s, node.args);
  return invokeCallable(s, receiver, args, getNodeLocation(s, node));
}

/** Retired reflection probes per receiver, with the `.^type` property that replaced each. */
const RETIRED_PROBE_REPLACEMENTS: Readonly<
  Record<'callable' | 'stream', Readonly<Record<string, string>>>
> = {
  callable: { input: 'inner', output: 'outer' },
  stream: { chunk: 'inner', output: 'outer' },
};

/** Suffix naming the `.^type` property that replaced a retired probe, or ''. */
function retiredProbeHint(
  key: string,
  receiverKind: 'callable' | 'stream',
  receiver: string
): string {
  const probes = RETIRED_PROBE_REPLACEMENTS[receiverKind];
  const replacement = Object.hasOwn(probes, key) ? probes[key] : undefined;
  return replacement === undefined
    ? ''
    : `; use ${receiver}.^type.${replacement}`;
}

/**
 * Evaluate annotation reflection access: .^key on callables, type values, and streams.
 * `.^type` reports the declared type when one is carried, else the inferred type;
 * `.^effective` always reports the inferred own type.
 */
// oxlint-disable-next-line require-await -- halt builders raise synchronously; the async boundary turns them into rejections
export async function evaluateAnnotationAccess(
  s: EvalState,
  value: RillValue,
  key: string,
  location: SourceLocation | undefined,
  declared?: TypeStructure
): Promise<RillValue> {
  if (key === 'type' && declared !== undefined) {
    return structureToTypeValue(declared);
  }
  if (key === 'type' || key === 'effective') {
    const typeValue: RillTypeValue = Object.freeze({
      __rill_type: true as const,
      typeName: inferTypeName(value),
      structure: inferStructure(value),
    });
    return typeValue;
  }

  if (isTypeValue(value)) {
    throwFatalHostHalt(
      {
        location,
        sourceId: s.ctx.sourceId,
        fn: 'evaluateAnnotationAccess',
      },
      ERROR_ATOMS[ERROR_IDS.RILL_R008],
      'Annotation access not supported on type values',
      { annotationKey: key }
    );
  }

  if (isStream(value)) {
    throwFatalHostHalt(
      {
        location,
        sourceId: s.ctx.sourceId,
        fn: 'evaluateAnnotationAccess',
      },
      ERROR_ATOMS[ERROR_IDS.RILL_R003],
      `annotation not found: ^${key}${retiredProbeHint(key, 'stream', '$s')}`,
      { actualType: 'stream' }
    );
  }

  if (!isCallable(value)) {
    accessHaltGate(value, {
      location,
      sourceId: s.ctx.sourceId,
      fn: 'evaluateAnnotationAccess',
    });
    throwFatalHostHalt(
      {
        location,
        sourceId: s.ctx.sourceId,
        fn: 'evaluateAnnotationAccess',
      },
      ERROR_ATOMS[ERROR_IDS.RILL_R003],
      `annotation not found: ^${key}`,
      { actualType: inferType(value) }
    );
  }

  const annotationValue = Object.hasOwn(value.annotations, key)
    ? value.annotations[key]
    : undefined;
  if (annotationValue === undefined) {
    throwFatalHostHalt(
      {
        location,
        sourceId: s.ctx.sourceId,
        fn: 'evaluateAnnotationAccess',
      },
      ERROR_ATOMS[ERROR_IDS.RILL_R008],
      `Annotation '${key}' not found${retiredProbeHint(key, 'callable', '$f')}`,
      { annotationKey: key }
    );
  }

  return annotationValue;
}
