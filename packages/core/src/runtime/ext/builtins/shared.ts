import type { RillValue, TypeStructure } from '../../core/types/structures.js';
import { runtimeStep } from '../../core/step-origin.js';
import {
  iterationElement,
  recordArgDeclared,
  setArgsDeclared,
  setPipe,
} from '../../core/types/declared.js';
import type { RuntimeContext } from '../../core/types/runtime.js';
import type { SourceLocation } from '../../../types.js';
import type { EvalState } from '../../core/eval/state.js';
import {
  internalCallable,
  isCallable,
  type RillCallable,
} from '../../core/callable.js';
import { isDict, isStream } from '../../core/types/guards.js';
import {
  DEFAULT_MAX_ITERATIONS,
  checkAborted,
} from '../../core/eval/shared.js';
import { invokeCallable as invokeCallableState } from '../../core/eval/handlers/closures.js';
import { invokeCallable } from '../../core/eval/index.js';
import { createChildContext } from '../../core/context.js';
import { validateStreamChunk } from '../../core/eval/handlers/collections.js';
import { accessHaltGate } from '../../core/eval/handlers/access.js';
import {
  throwCatchableTypeHalt,
  throwFatalHostHalt,
  type TypeHaltSite,
} from '../../core/types/halt.js';
import { inferType } from '../../core/types/registrations.js';
import { ERROR_ATOMS, ERROR_IDS } from '../../../error-registry.js';

const EMPTY_STEP: Record<string, RillValue> = Object.freeze({});

/** Read view of a step: the step itself when it is a dict, else an empty record. */
function getStepView(step: RillValue): Record<string, RillValue> {
  return isDict(step) ? step : EMPTY_STEP;
}

/**
 * Validate that `value` is a non-negative integer and return it.
 * Halts with #INVALID_INPUT otherwise; recovery does not catch the halt.
 * `site` must carry `fn`.
 */
export function requireNonNegativeInteger(
  value: number,
  fn: string,
  param: string,
  site: TypeHaltSite
): number {
  if (!Number.isInteger(value)) {
    throwFatalHostHalt(
      site,
      'INVALID_INPUT',
      `${fn}: ${param} must be an integer, got ${value}`
    );
  }
  if (value < 0) {
    throwFatalHostHalt(
      site,
      'INVALID_INPUT',
      `${fn}: ${param} cannot be negative, got ${value}`
    );
  }
  return value;
}

/**
 * Walk an iterator or stream until `cap` value-bearing elements have been
 * produced (or the sequence is exhausted), collecting those values.
 * Returns the collected elements and the tail step positioned immediately
 * after the last produced value.
 * Used by take() and skip() to avoid materialising the entire sequence.
 *
 * `cap` counts produced elements, not raw steps. A stream from
 * `createRillStream` begins with a value-less "pending" head step
 * (done:false with no `value`); the first `.next` pulls the first chunk.
 * That head step is a positioning step, not an element, so it counts toward
 * neither `cap` nor the raw-step budget below — otherwise take() returns one
 * element short, skip() keeps one too many, and a stream of exactly
 * DEFAULT_MAX_ITERATIONS chunks trips the budget. Iterators (range, cycle, iterate) carry a
 * value in their head step and are unaffected: every step they emit is a
 * produced element. This mirrors expandStream/expandIterator, which push a
 * step's value only when it is not undefined.
 *
 * Bounded by raw steps taken (DEFAULT_MAX_ITERATIONS), not just `produced`; only the
 * stream's own pending head is exempt, every later step counts whether or not
 * it carries a value: a
 * user-authored iterator that returns `{done: false, next: ...}` with no
 * `value` field never increments `produced` and would otherwise loop
 * forever. Mirrors the expandIterator/expandStream DEFAULT_MAX_ITERATIONS guard. Raised as
 * a non-catchable #RILL_R010, matching batch/window/start_when/stop_when
 * (functions/slicing.ts): a step limit is never recovered.
 */
export async function walkIteratorSteps(
  start: RillValue,
  cap: number,
  evaluator: EvalState,
  location: { line: number; column: number; offset: number },
  sourceId: string | undefined,
  stopAtCap: boolean = false
): Promise<{
  elements: RillValue[];
  tail: RillValue;
  kind: string | undefined;
}> {
  const elements: RillValue[] = [];
  let current: RillValue = start;
  // The `__rill_stream` discriminator persists across every step a stream
  // produces (see createRillStream), so checking it once up front correctly
  // classifies every subsequent step too.
  const streamInput = isStream(start);
  const site = {
    location,
    sourceId: sourceId ?? '<unknown>',
    fn: 'walkIteratorSteps',
  };

  let produced = 0;
  let steps = 0;
  // A stream's starting step is its value-less pending head: the one step
  // exempt from the raw-step budget. Every later step counts.
  let headExempt = streamInput && !('value' in getStepView(current));
  let expectedType: string | undefined;
  while (produced < cap) {
    checkAborted(evaluator);
    const view = getStepView(current);
    if (view['done'] === true) break;
    if (steps >= DEFAULT_MAX_ITERATIONS) {
      throwFatalHostHalt(
        site,
        ERROR_ATOMS[ERROR_IDS.RILL_R010],
        `Iterator/stream exceeded ${DEFAULT_MAX_ITERATIONS} step limit without producing ${cap} value(s)`
      );
    }
    if (headExempt) {
      headExempt = false;
    } else {
      steps++;
    }
    const val: RillValue | undefined = view['value'];
    // Streams accept any step with a `value` key (so `validateStreamChunk`
    // can reject an explicit `undefined`); iterators, matching
    // expandIterator, only treat `value !== undefined` as a produced
    // element.
    if (streamInput && 'value' in view) {
      validateStreamChunk(val, produced, site);
    }

    // Count this step toward `cap` only when it produced a value, and do so
    // before advancing: `take()` needs to stop without pulling the next
    // chunk once it has what it needs.
    if (val !== undefined) {
      const actualType = inferType(val);
      if (expectedType === undefined) {
        expectedType = actualType;
      } else if (actualType !== expectedType) {
        throwCatchableTypeHalt(
          site,
          'TYPE_MISMATCH',
          `Chunk type mismatch: expected ${expectedType}, got ${actualType}`,
          'runtime',
          { expectedType, actualType }
        );
      }
      elements.push(val);
      produced++;
    }

    // `take()` (stopAtCap: true) stops as soon as the cap is reached,
    // without pulling another step from the source. `skip()` (stopAtCap:
    // false, the default) keeps its existing tail-positioning semantics: it
    // always advances past the last produced value so the returned tail
    // resumes immediately after it.
    if (stopAtCap && produced === cap) {
      break;
    }

    // Advance to the next step regardless of whether this step carried a
    // value: the value-less stream head still has to be stepped over to
    // reach the first chunk.
    const nextClosure = view['next'];
    if (nextClosure === undefined || !isCallable(nextClosure)) {
      if (nextClosure !== undefined) accessHaltGate(nextClosure, site);
      throwFatalHostHalt(
        site,
        ERROR_ATOMS[ERROR_IDS.RILL_R002],
        'Iterator/stream .next must be a function'
      );
    }
    const nextStep = await invokeCallableState(
      evaluator,
      nextClosure,
      [],
      location,
      'next'
    );
    // A mid-stream host throw inside `.next` (e.g. the underlying
    // AsyncIterable's `next()` rejecting) reshapes to an invalid `RillValue`
    // at the extension dispatch boundary rather than throwing directly (see
    // `reshapeHostThrow` in closures.ts). Route it through the same
    // access-halt gate `expandStream`/`walkStreamOrIteratorElements` use so
    // it surfaces as a catchable halt carrying the original message/trace
    // instead of being cast into a malformed step and misreported as a
    // `.next` protocol violation.
    accessHaltGate(nextStep, site);
    if (typeof nextStep !== 'object' || nextStep === null) {
      throwFatalHostHalt(
        site,
        ERROR_ATOMS[ERROR_IDS.RILL_R002],
        'Iterator/stream .next must return an object'
      );
    }
    current = nextStep;
  }

  return { elements, tail: current, kind: expectedType };
}

/**
 * Slice `elements` into chunks of `size`. The last chunk may be smaller
 * than `size` when `elements.length` is not an exact multiple.
 * Used by `fan`, `filter` (concurrency batches) and `batch` (output chunks).
 */
export function chunkSlice(elements: RillValue[], size: number): RillValue[][] {
  const chunks: RillValue[][] = [];
  for (let i = 0; i < elements.length; i += size) {
    chunks.push(elements.slice(i, i + size));
  }
  return chunks;
}

/**
 * True when `str` contains no surrogate-pair (astral) characters, i.e. every
 * UTF-16 code unit is also a full Unicode code point.
 *
 * Code-point-correct string methods (`.len`, `.head`, `.tail`, `.at`,
 * `.index_of`) must not split an astral character (e.g. "😀") into a lone
 * surrogate half, so they materialize `[...str]` to walk code points. That
 * array allocation is O(n) on every call, which makes repeated per-index
 * access (`range(0, $s.len) -> seq({ $s -> .at($) })`) O(n²). Strings with no
 * astral characters can use `.length`/`charAt`/direct indexing instead,
 * which are O(1) per access, while astral strings still take the
 * code-point-correct path.
 */
export function isBmpOnly(str: string): boolean {
  return !/[\uD800-\uDBFF]/.test(str);
}

/**
 * Internal type alias for built-in method implementations. `carried` holds the
 * declared type of each call position, receiver first then the arguments;
 * a position with no declared type reads as undefined.
 */
export type RillMethod = (
  receiver: RillValue,
  args: RillValue[],
  ctx: RuntimeContext,
  location?: SourceLocation,
  carried?: readonly (TypeStructure | undefined)[]
) => RillValue | Promise<RillValue>;

// ============================================================
// ITERATOR HELPERS
// ============================================================

/**
 * Create an iterator for a list at the given index.
 * Returns { value, done, next } dict.
 */
export function makeListIterator(list: RillValue[], index: number): RillValue {
  const value = list[index];
  if (value === undefined) {
    return runtimeStep({
      done: true,
      next: internalCallable(() => makeListIterator(list, index)),
    });
  }
  return runtimeStep({
    value,
    done: false,
    next: internalCallable(() => makeListIterator(list, index + 1)),
  });
}

/**
 * Create an iterator for a string at the given index.
 * Returns { value, done, next } dict.
 *
 * Iteration is by Unicode code point, not UTF-16 code unit, so astral
 * characters (e.g. "😀") are emitted whole and never split into lone
 * surrogates. This matches how .len, .head, .tail, .at, and slice<> index
 * strings, and how seq/fan/take/skip traverse them.
 */
export function makeStringIterator(str: string, index: number): RillValue {
  return makeCodePointIterator(Array.from(str), index);
}

/**
 * Iterate a pre-split array of code points. Splitting once and recursing over
 * the shared array keeps stepping O(1) rather than re-scanning the string on
 * every `.next`.
 */
function makeCodePointIterator(codePoints: string[], index: number): RillValue {
  const value = codePoints[index];
  if (value === undefined) {
    return runtimeStep({
      done: true,
      next: internalCallable(() => makeCodePointIterator(codePoints, index)),
    });
  }
  return runtimeStep({
    value,
    done: false,
    next: internalCallable(() => makeCodePointIterator(codePoints, index + 1)),
  });
}

/**
 * Create an iterator for a dict at the given index.
 * Dict iteration yields { key, value } entries in sorted string-key order.
 */
export function makeDictIterator(
  dict: Record<string, RillValue>,
  index: number
): RillValue {
  const entries: Array<{ key: RillValue; value: RillValue }> = [];
  for (const key of Object.keys(dict).sort()) {
    const value = dict[key];
    if (value !== undefined) entries.push({ key, value });
  }
  const entry = entries[index];
  if (entry === undefined) {
    return runtimeStep({
      done: true,
      next: internalCallable(() => makeDictIterator(dict, index)),
    });
  }
  return runtimeStep({
    value: { key: entry.key, value: entry.value },
    done: false,
    next: internalCallable(() => makeDictIterator(dict, index + 1)),
  });
}

/**
 * Describes one step produced by a makeGenericIterator step function.
 * done:true   — the sequence is exhausted; no value emitted.
 * done:false  — emit value and continue with next seed.
 */
type GenericStepResult =
  | { done: true }
  | { done: false; value: RillValue; next: number };

/**
 * Build a lazy iterator from a seed value and a pure step function.
 *
 * fn(current) returns either { done: true } to terminate the sequence, or
 * { done: false, value, next } to emit value and advance the seed to next.
 *
 * This is the private unification point for range and repeat; iterate is
 * the public-facing builtin that uses it via an async wrapper.
 *
 * @internal
 */
export function makeGenericIterator(
  seed: number,
  fn: (current: number) => GenericStepResult
): RillValue {
  const step = (current: number): RillValue => {
    const result = fn(current);
    if (result.done) {
      return runtimeStep({
        done: true,
        next: internalCallable(() => step(current)),
      });
    }
    return runtimeStep({
      value: result.value,
      done: false,
      next: internalCallable(() => step(result.next)),
    });
  };
  return step(seed);
}

/**
 * Bind one collection element into a per-element body context and build the
 * body's call args. The element's declared type is the declared list's
 * element type when the collection argument (`list`, position 0 of the
 * marshalled `record`) is a declared list; every other collection, and every
 * stream or iterator, carries nothing and each element is judged by its own
 * type. `extra` args (a fold accumulator)
 * follow the element and carry nothing.
 */
function bindElement(
  childCtx: RuntimeContext,
  element: RillValue,
  record: Readonly<Record<string, RillValue>>,
  extra: readonly RillValue[] = []
): RillValue[] {
  const declared = iterationElement(recordArgDeclared(record, 0));
  setPipe(childCtx, element, declared);
  const callArgs: RillValue[] = [element, ...extra];
  if (declared !== undefined) {
    setArgsDeclared(
      callArgs,
      callArgs.map((_, i) => (i === 0 ? declared : undefined))
    );
  }
  return callArgs;
}

/**
 * Assert that `value` is a function, halting non-catchably otherwise with
 * "<op>: <role> must be a function, got <type>". `code` is the halt's error
 * code and `site` must carry `fn`.
 */
export function requireFunctionArg(
  value: RillValue,
  op: string,
  role: string,
  code: string,
  site: TypeHaltSite
): asserts value is RillCallable {
  if (!isCallable(value)) {
    accessHaltGate(value, site);
    throwFatalHostHalt(
      site,
      code,
      `${op}: ${role} must be a function, got ${inferType(value)}`
    );
  }
}

/**
 * Call a collection operator's function for one element in a fresh child
 * context. The call passes exactly `[element]`, or `[element, ...extra]` when
 * `extra` carries the accumulator (fold and acc), so the callee's declared
 * arity decides what binds. It sets no `@` variable and leaves the callee's
 * defining scope alone.
 *
 * @internal
 */
export function callWithElement(
  body: RillCallable,
  ctx: RuntimeContext,
  element: RillValue,
  record: Readonly<Record<string, RillValue>>,
  location: SourceLocation | undefined,
  options: {
    readonly extra?: readonly RillValue[] | undefined;
    readonly forkCallDepth?: boolean | undefined;
  } = {}
): Promise<RillValue> {
  const childCtx =
    options.forkCallDepth === true
      ? createChildContext(ctx, { forkCallDepth: true })
      : createChildContext(ctx);
  const callArgs = bindElement(childCtx, element, record, options.extra);
  return invokeCallable(body, callArgs, childCtx, location);
}
