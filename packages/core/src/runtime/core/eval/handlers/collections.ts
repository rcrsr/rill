/**
 * Iterable helpers
 *
 * Provides exported iterable helper functions:
 * - getIterableElements: expand any iterable to a flat list
 * - expandIterator: drive an iterator protocol to completion
 * - expandStream: drain an async stream to a list
 *
 * Module functions shared across the evaluator.
 * The evaluate* operator methods (each/map/fold/filter) are removed.
 *
 * @internal
 */

import type { SourceLocation } from '../../../../types.js';
import type { RillOrdered, RillValue } from '../../types/structures.js';
import { inferType } from '../../types/registrations.js';
import {
  isIterator,
  isMap,
  isOrdered,
  isPlainDict,
  isStream,
  positionalElements,
} from '../../types/guards.js';
import type { RillStream } from '../../types/structures.js';
import type { RuntimeContext } from '../../types/runtime.js';
import { BreakSignal } from '../../signals.js';
import { isCallable } from '../../callable.js';
import { keyedEntries } from '../../types/dict-keys.js';
import { rejectHeldEntries } from '../../types/held-block.js';
import {
  invokeStreamDispose,
  releaseStreamAfterHalt,
} from '../../types/constructors.js';
import {
  throwCatchableHostHalt,
  throwCatchableTypeHalt,
  throwFatalHostHalt,
} from '../../types/halt.js';
import type { TypeHaltSite } from '../../types/halt.js';
import { getEvalState } from '../state.js';
import type { EvalState } from '../state.js';
import {
  checkAborted,
  DEFAULT_MAX_ITERATIONS,
  isFieldReceiver,
  throwSourceKindHalt,
} from '../shared.js';
import { invokeCallable } from './closures.js';
import { accessHaltGate } from './access.js';
import { ERROR_IDS, ERROR_ATOMS } from '../../../../error-registry.js';

// ============================================================
// STEP VIEW
// ============================================================

/** Step with no fields; every bracket read on it yields undefined. */
const EMPTY_STEP: Readonly<Record<string, RillValue>> = Object.freeze({});

/**
 * View an iterator or stream step as a field record. Plain dicts and streams
 * are returned as-is; any other value reads as a step with no fields, which
 * matches a bracket read on it.
 */
function toStepView(step: RillValue): Record<string, RillValue> {
  return isFieldReceiver(step) ? step : EMPTY_STEP;
}

/**
 * Host stream steps may carry a non-boolean `done`; any JS-truthy value ends
 * the stream, matching the original truthiness test.
 */
function isStreamStepDone(step: Record<string, RillValue>): boolean {
  const done: unknown = step['done'];
  return (
    done !== undefined &&
    done !== false &&
    done !== 0 &&
    done !== '' &&
    !Number.isNaN(done)
  );
}

// ============================================================
// EXPORTED ITERABLE HELPERS
// ============================================================

/**
 * True for a keyed collection source: an ordered, or a plain dict that is not
 * an iterator.
 */
export function isKeyedSource(
  value: RillValue
): value is RillOrdered | Record<string, RillValue> {
  return isOrdered(value) || (isPlainDict(value) && !isIterator(value));
}

/**
 * Get elements from a collection source: list, tuple, string (code points),
 * stream, iterator, ordered, map, or plain dict.
 *
 * An ordered and a map yield one dict[key, value] per entry in insertion
 * order; a plain dict yields the same shape in canonical key order. Any other value raises
 * RILL-R002 naming its kind.
 *
 * @param input - The value to iterate over
 * @param ctx - Runtime context (used by iterator/stream expansion)
 * @param node - AST node providing span for error locations
 * @param limit - Maximum iteration count (default: DEFAULT_MAX_ITERATIONS)
 */
// oxlint-disable-next-line require-await -- halt builders raise synchronously; the async boundary turns them into rejections
export async function getIterableElements(
  input: RillValue,
  ctx: RuntimeContext,
  node: { span: { start: SourceLocation } },
  limit: number = DEFAULT_MAX_ITERATIONS
): Promise<RillValue[]> {
  const site = {
    location: node.span.start,
    sourceId: ctx.sourceId,
    fn: 'getIterableElements',
  };
  if (Array.isArray(input)) {
    rejectHeldEntries(input, 'iteration', site, 'direct');
    return input;
  }
  const positional = positionalElements(input);
  if (positional !== undefined) {
    rejectHeldEntries(input, 'iteration', site, 'direct');
    return [...positional];
  }
  if (typeof input === 'string') {
    return Array.from(input);
  }
  const evaluator: EvalState = getEvalState(ctx);
  // Check for stream BEFORE iterator (streams satisfy iterator shape)
  if (isStream(input)) {
    return expandStream(input, evaluator, node, limit);
  }
  // Check for iterator protocol BEFORE generic dict handling
  if (isIterator(input)) {
    return expandIterator(input, evaluator, node, limit);
  }
  if (isOrdered(input) || isMap(input) || isPlainDict(input)) {
    rejectHeldEntries(input, 'iteration', site, 'direct');
    // An ordered and a map yield insertion order; a dict yields canonical key
    // order (string keys sorted by UTF-16 code unit).
    return keyedEntries(input).map((e) => ({ key: e.key, value: e.value }));
  }
  return throwSourceKindHalt(
    {
      location: node.span.start,
      sourceId: ctx.sourceId,
      fn: 'getIterableElements',
    },
    'Collection operators',
    ['list', 'tuple', 'string', 'dict', 'ordered', 'map', 'iterator', 'stream'],
    input,
    'require'
  );
}

/**
 * Expand an iterator to a list of values.
 * Respects iteration limits to prevent infinite loops.
 *
 * @param iterator - The iterator value ({ done, value, next })
 * @param evaluator - EvalState used for abort checks and callable invocation
 * @param node - AST node providing span for error locations
 * @param limit - Maximum iteration count (default: DEFAULT_MAX_ITERATIONS)
 */
async function expandIterator(
  iterator: RillValue,
  evaluator: EvalState,
  node: { span: { start: SourceLocation } },
  limit: number = DEFAULT_MAX_ITERATIONS
): Promise<RillValue[]> {
  const elements: RillValue[] = [];
  let current = toStepView(iterator);
  let count = 0;

  while (current['done'] !== true && count < limit) {
    checkAborted(evaluator);
    const val = current['value'];
    if (val !== undefined) {
      elements.push(val);
    }
    count++;

    // Invoke next() to get the next iterator
    const nextClosure = current['next'];
    if (nextClosure === undefined || !isCallable(nextClosure)) {
      if (nextClosure !== undefined) {
        accessHaltGate(nextClosure, {
          location: node.span.start,
          sourceId: evaluator.ctx.sourceId,
          fn: 'expandIterator',
        });
      }
      // fatal: iterator invariant violation, not user-recoverable
      throwFatalHostHalt(
        {
          location: node.span.start,
          sourceId: evaluator.ctx.sourceId,
          fn: 'expandIterator',
        },
        ERROR_ATOMS[ERROR_IDS.RILL_R002],
        'Iterator .next must be a function'
      );
    }
    const nextIterator = await invokeCallable(
      evaluator,
      nextClosure,
      [],
      node.span.start,
      'next'
    );
    accessHaltGate(nextIterator, {
      location: node.span.start,
      sourceId: evaluator.ctx.sourceId,
      fn: 'expandIterator',
    });
    if (typeof nextIterator !== 'object' || nextIterator === null) {
      // fatal: iterator invariant violation, not user-recoverable
      throwFatalHostHalt(
        {
          location: node.span.start,
          sourceId: evaluator.ctx.sourceId,
          fn: 'expandIterator',
        },
        ERROR_ATOMS[ERROR_IDS.RILL_R002],
        'Iterator .next must return iterator'
      );
    }
    current = toStepView(nextIterator);
  }

  // The loop halts either because the iterator is exhausted (done) or because
  // count reached the limit. Only the latter — more elements remaining past the
  // ceiling — is an overrun. Exactly `limit` elements that fully consume the
  // iterator is within bounds; the (limit+1)th element triggers the halt.
  if (count >= limit && current['done'] !== true) {
    // fatal: resource limit exceeded
    throwFatalHostHalt(
      {
        location: node.span.start,
        sourceId: evaluator.ctx.sourceId,
        fn: 'expandIterator',
      },
      ERROR_ATOMS[ERROR_IDS.RILL_R010],
      `Iterator expansion exceeded ${limit} iterations`,
      { limit, iterations: count }
    );
  }

  return elements;
}

/**
 * Validate a single stream chunk value before it is accepted into the
 * expanded element list.
 *
 * A `null` or `undefined` chunk breaks the host contract and halts fatally with
 * `#RILL_R085`. A non-finite number (NaN, Infinity, -Infinity) or a callable
 * halts as a catchable `INVALID_INPUT`.
 *
 * @param value - The chunk value to validate
 * @param index - 0-based chunk index, used in the halt message
 * @param site - Halt site describing the calling stream operator
 */
export function validateStreamChunk(
  value: RillValue | undefined,
  index: number,
  site: TypeHaltSite
): void {
  if (value === undefined || value === null) {
    throwFatalHostHalt(
      site,
      ERROR_ATOMS[ERROR_IDS.RILL_R085],
      `Invalid stream chunk at index ${index}: chunk value is ${value === null ? 'null' : 'undefined'}`
    );
  }

  let reason: string | undefined;

  if (typeof value === 'number' && !Number.isFinite(value)) {
    reason = `chunk value is a non-finite number (${value})`;
  } else if (isCallable(value)) {
    reason = 'chunk value is a callable/function';
  }

  if (reason !== undefined) {
    throwCatchableHostHalt(
      site,
      'INVALID_INPUT',
      `Invalid stream chunk at index ${index}: ${reason}`
    );
  }
}

/**
 * Result of a lazy stream/iterator walk: the per-element results produced
 * by `onElement`, and whether the walk stopped because the body raised
 * `break` (`broke: true`) versus draining the source to completion.
 */
export interface LazyWalkResult {
  results: RillValue[];
  broke: boolean;
}

/**
 * Drive a stream or iterator one raw step at a time, invoking `onElement`
 * for each produced value instead of materializing the whole sequence up
 * front via `getIterableElements`. Used by `seq`/`acc` so a `break` in the
 * body bounds how many steps are pulled from an infinite stream/iterator.
 *
 * Preserves, per input kind, the same guarantees the eager
 * expandStream/expandIterator paths gave:
 * - stream input: per-chunk `validateStreamChunk` and cross-chunk type
 *   consistency (`#TYPE_MISMATCH`), matching expandStream.
 * - iterator input: no chunk validation or type-consistency check,
 *   matching expandIterator (which does neither).
 * - both: `checkAborted` per step and a raw-step `limit` ceiling that halts
 *   fatally with `#RILL_R010` when exceeded, matching
 *   expandStream/expandIterator's fatal classification.
 *
 * On `BreakSignal` from `onElement`, disposes the stream (a no-op for
 * iterators, which carry no dispose hook) and returns the partial results
 * collected so far (`broke: true`). On any other throw — a body halt or a
 * stream/iterator protocol error — disposes and re-throws.
 *
 * @param input - The stream or iterator value being walked
 * @param ctx - Runtime context (used for abort checks and callable invocation)
 * @param node - AST node providing span for error locations
 * @param fnName - Calling builtin's name, used in halt-site diagnostics
 * @param onElement - Invoked with each produced value and its 0-based index
 * @param limit - Maximum raw-step count (default: DEFAULT_MAX_ITERATIONS)
 */
export async function walkStreamOrIteratorElements(
  input: RillValue,
  ctx: RuntimeContext,
  node: { span: { start: SourceLocation } },
  fnName: string,
  onElement: (element: RillValue, index: number) => Promise<RillValue>,
  limit: number = DEFAULT_MAX_ITERATIONS
): Promise<LazyWalkResult> {
  const evaluator: EvalState = getEvalState(ctx);
  const streamInput = isStream(input);
  const results: RillValue[] = [];
  let current: Record<string, RillValue> = toStepView(input);
  let count = 0;
  let expectedType: string | undefined;
  // A stream's starting step is its value-less pending head. It is the one
  // step exempt from the raw-step ceiling; every later step counts.
  let headExempt = streamInput && !('value' in current);

  const site = {
    location: node.span.start,
    sourceId: evaluator.ctx.sourceId,
    fn: fnName,
  };

  const dispose = (): void => {
    if (!streamInput || !isStream(input)) return;
    invokeStreamDispose(input, site);
  };

  try {
    while (current['done'] !== true && count < limit) {
      checkAborted(evaluator);
      // The pending head has no `value` key; every non-done step
      // (including the initial produced chunk) carries one. Streams accept
      // any step with a `value` key (so `validateStreamChunk` can reject an
      // explicit `undefined`); iterators, matching `expandIterator`, only
      // treat `value !== undefined` as a produced element.
      const hasValue = streamInput
        ? 'value' in current
        : current['value'] !== undefined;
      if (hasValue) {
        const val = current['value'];
        const index = results.length;
        if (streamInput) {
          validateStreamChunk(val, index, site);
        }
        if (val === undefined) {
          // fatal: unreachable, chunk validation halts on an undefined value
          throwFatalHostHalt(
            site,
            ERROR_ATOMS[ERROR_IDS.RILL_R002],
            'Stream chunk value is undefined'
          );
        }
        if (streamInput) {
          const actualType = inferType(val);
          if (expectedType === undefined) {
            expectedType = actualType;
          } else if (actualType !== expectedType) {
            throwCatchableTypeHalt(
              site,
              'TYPE_MISMATCH',
              `Stream chunk type mismatch: expected ${expectedType}, got ${actualType} at index ${index}`,
              'runtime',
              { expectedType, actualType }
            );
          }
        }
        const result = await onElement(val, index);
        results.push(result);
      }
      if (headExempt) {
        headExempt = false;
      } else {
        count++;
      }

      // Invoke next() to advance the stream/iterator
      const nextClosure = current['next'];
      if (nextClosure === undefined || !isCallable(nextClosure)) {
        if (nextClosure !== undefined) accessHaltGate(nextClosure, site);
        // fatal: stream/iterator invariant violation, not user-recoverable
        throwFatalHostHalt(
          site,
          ERROR_ATOMS[ERROR_IDS.RILL_R002],
          `${streamInput ? 'Stream' : 'Iterator'} .next must be a function`
        );
      }
      const nextStep = await invokeCallable(
        evaluator,
        nextClosure,
        [],
        node.span.start,
        'next'
      );
      // A mid-stream host throw inside `.next` (e.g. the underlying
      // AsyncIterable's `next()` rejecting) reshapes to an invalid
      // `RillValue` at the extension dispatch boundary rather than
      // throwing directly (see `reshapeHostThrow` in closures.ts). Route
      // it through the same access-halt gate every other invalid-value
      // access uses so it surfaces as a catchable halt carrying the
      // original message/trace instead of being cast into a malformed
      // stream step and misreported as a `.next` protocol violation.
      accessHaltGate(nextStep, site);
      if (typeof nextStep !== 'object' || nextStep === null) {
        // fatal: stream/iterator invariant violation, not user-recoverable
        throwFatalHostHalt(
          site,
          ERROR_ATOMS[ERROR_IDS.RILL_R002],
          `${streamInput ? 'Stream' : 'Iterator'} .next must return ${
            streamInput ? 'a stream step' : 'an iterator'
          }`
        );
      }
      current = toStepView(nextStep);
    }
  } catch (e) {
    if (e instanceof BreakSignal) {
      dispose();
      return { results, broke: true };
    }
    if (streamInput && isStream(input)) releaseStreamAfterHalt(input, site);
    throw e;
  }

  // Exactly `limit` counted raw steps (the stream's pending head is not
  // counted) that fully drain the source (done) is within bounds; only a
  // source still producing past the ceiling is an overrun.
  if (count >= limit && current['done'] !== true) {
    // fatal: resource limit exceeded
    throwFatalHostHalt(
      site,
      ERROR_ATOMS[ERROR_IDS.RILL_R010],
      `${streamInput ? 'Stream' : 'Iterator'} expansion exceeded ${limit} iterations`,
      { limit, iterations: count }
    );
  }

  return { results, broke: false };
}

/**
 * Expand a stream to a list of chunk values.
 * Consumes async chunks by repeatedly calling the stream's next callable.
 * Respects iteration limits to prevent unbounded expansion.
 *
 * On any halt or control signal raised while draining the stream, calls the
 * stream's dispose callable (if present, and idempotent) before re-throwing.
 *
 * @param stream - The stream value ({ __rill_stream, done, value, next })
 * @param evaluator - EvalState used for abort checks, callable invocation, and sourceId
 * @param node - AST node providing span for error locations
 * @param limit - Maximum iteration count (default: DEFAULT_MAX_ITERATIONS)
 */
async function expandStream(
  stream: RillStream,
  evaluator: EvalState,
  node: { span: { start: SourceLocation } },
  limit: number = DEFAULT_MAX_ITERATIONS
): Promise<RillValue[]> {
  const elements: RillValue[] = [];
  let current: Record<string, RillValue> = stream;
  let count = 0;
  let expectedType: string | undefined;
  // The starting step is the value-less pending head. It is the one step
  // exempt from the raw-step ceiling; every later step counts.
  let headExempt = !('value' in current);

  const site = {
    location: node.span.start,
    sourceId: evaluator.ctx.sourceId,
    fn: 'expandStream',
  };

  try {
    while (!isStreamStepDone(current) && count < limit) {
      checkAborted(evaluator);
      // The pending head has no `value` key; every non-done chunk step
      // (including the initial produced chunk) carries one.
      if ('value' in current) {
        const val = current['value'];
        // 0-based chunk index: how many chunks have been accepted so far,
        // not the raw step count.
        const chunkIndex = elements.length;
        validateStreamChunk(val, chunkIndex, site);
        if (val === undefined) {
          // fatal: unreachable, chunk validation halts on an undefined value
          throwFatalHostHalt(
            site,
            ERROR_ATOMS[ERROR_IDS.RILL_R002],
            'Stream chunk value is undefined'
          );
        }
        const actualType = inferType(val);
        if (expectedType === undefined) {
          expectedType = actualType;
        } else if (actualType !== expectedType) {
          throwCatchableTypeHalt(
            site,
            'TYPE_MISMATCH',
            `Stream chunk type mismatch: expected ${expectedType}, got ${actualType} at index ${chunkIndex}`,
            'runtime',
            { expectedType, actualType }
          );
        }
        elements.push(val);
      }
      if (headExempt) {
        headExempt = false;
      } else {
        count++;
      }

      // Invoke next() to advance the stream
      const nextClosure = current['next'];
      if (nextClosure === undefined || !isCallable(nextClosure)) {
        if (nextClosure !== undefined) accessHaltGate(nextClosure, site);
        // fatal: stream invariant violation, not user-recoverable
        throwFatalHostHalt(
          site,
          ERROR_ATOMS[ERROR_IDS.RILL_R002],
          'Stream .next must be a function'
        );
      }
      const nextStep = await invokeCallable(
        evaluator,
        nextClosure,
        [],
        node.span.start,
        'next'
      );
      // A mid-stream host throw inside `.next` (e.g. the underlying
      // AsyncIterable's `next()` rejecting) reshapes to an invalid
      // `RillValue` at the extension dispatch boundary rather than
      // throwing directly (see `reshapeHostThrow` in closures.ts). Route
      // it through the same access-halt gate every other invalid-value
      // access uses so it surfaces as a catchable halt carrying the
      // original message/trace instead of being cast into a malformed
      // stream step and misreported as a `.next` protocol violation.
      accessHaltGate(nextStep, site);
      if (typeof nextStep !== 'object' || nextStep === null) {
        // fatal: stream invariant violation, not user-recoverable
        throwFatalHostHalt(
          site,
          ERROR_ATOMS[ERROR_IDS.RILL_R002],
          'Stream .next must return a stream step'
        );
      }
      current = toStepView(nextStep);
    }
  } catch (e) {
    // Dispose stream resources (idempotent) before re-throwing, regardless
    // of the error kind, for symmetry with `walkStreamOrIteratorElements`.
    releaseStreamAfterHalt(stream, site);
    throw e;
  }

  // Exactly `limit` counted raw steps (the pending head is not counted) that
  // fully drain the stream (done) is within bounds; only a stream still
  // producing past the ceiling is an overrun.
  if (count >= limit && !isStreamStepDone(current)) {
    // fatal: resource limit exceeded
    throwFatalHostHalt(
      site,
      ERROR_ATOMS[ERROR_IDS.RILL_R010],
      `Stream expansion exceeded ${limit} iterations`,
      { limit, iterations: count }
    );
  }

  return elements;
}
