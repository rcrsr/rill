/**
 * Value Constructors
 *
 * Factory functions for creating Rill compound values (tuples, ordered,
 * vectors) and collection utilities (emptyForType, copyValue).
 *
 * Import constraints:
 * - Imports from ./structures.js and ./guards.js
 * - No imports from values.ts or callable.ts. The callable() factory comes from
 *   ../callable-factory.js, a leaf, because callable.ts imports this module.
 */

import type {
  RillMap,
  RillMapKey,
  RillOrdered,
  RillStream,
  RillTuple,
  RillValue,
  RillVector,
  TypeStructure,
} from './structures.js';
import {
  isCallable,
  isDict,
  isFieldDescriptor,
  isIterator,
  isMap,
  isMapKey,
  isOrdered,
  isStream,
  isTuple,
  isTypeValue,
  isVector,
  mapKeyId,
  scalarKindOf,
} from './guards.js';
import { setDictField } from './dict-keys.js';
import { internalCallable } from '../callable-factory.js';
import { notifyActivity } from '../activity.js';
import {
  isRillChunks,
  markHostChunkStep,
  runtimeStep,
} from '../step-origin.js';
import { RuntimeError } from '../../../types.js';
import { ERROR_ATOMS, ERROR_IDS } from '../../../error-registry.js';
import {
  RuntimeHaltSignal,
  throwFatalHostHalt,
  throwTypeHalt,
  type TypeHaltSite,
} from './halt.js';
import { ControlSignal } from '../signals.js';

/**
 * Create ordered from entries array (named, preserves insertion order).
 * Entries may be 2-element [name, value] or 3-element [name, value, default]
 * tuples; the third element is an optional default value.
 */
export function createOrdered(
  entries: [string, RillValue, RillValue?][]
): RillOrdered {
  return Object.freeze({ __rill_ordered: true, entries: [...entries] });
}

/** A map-entry fault: the halt code and message a bad entry list raises. */
export interface MapEntryFault {
  readonly code: 'TYPE_MISMATCH' | 'INVALID_INPUT';
  readonly message: string;
}

/**
 * The first fault in a candidate map entry list, or undefined when it is
 * valid: every key a scalar, all keys of one kind, no two keys equal by
 * value. Shared by map literal evaluation, `createMap`, and the host-result
 * brand check so the three agree on what a map is.
 */
export function mapEntryFault(
  entries: readonly (readonly [RillValue, RillValue])[]
): MapEntryFault | undefined {
  const check = createMapKeyChecker();
  for (const [key] of entries) {
    const fault = check(key);
    if (fault !== undefined) return fault;
  }
  return undefined;
}

/**
 * A stateful single-key validator for building a map incrementally: each call
 * returns the fault the next key raises given the keys accepted so far, or
 * undefined and records the key. `mapEntryFault` is this checker over a list.
 */
export function createMapKeyChecker(): (
  key: RillValue
) => MapEntryFault | undefined {
  const seen = new Set<string>();
  let kind: string | undefined;
  return (key) => {
    let fault: MapEntryFault | undefined;
    if (!isMapKey(key)) {
      fault = {
        code: 'TYPE_MISMATCH',
        message:
          'Map key must be a scalar: string, number, bool, atom, datetime, or duration',
      };
    } else {
      const keyKind = scalarKindOf(key);
      const id = mapKeyId(key);
      if (kind !== undefined && kind !== keyKind) {
        fault = {
          code: 'TYPE_MISMATCH',
          message: `Map keys must share one kind, found ${kind} and ${keyKind}`,
        };
      } else if (seen.has(id)) {
        fault = { code: 'INVALID_INPUT', message: 'Duplicate map key' };
      } else {
        kind = keyKind;
        seen.add(id);
      }
    }
    return fault;
  };
}

/** Freeze already validated entries into a map value. */
export function freezeMap(
  entries: readonly (readonly [RillMapKey, RillValue])[]
): RillMap {
  return Object.freeze({
    __rill_map: true,
    entries: Object.freeze([...entries]),
  });
}

/**
 * Create a map from entries, preserving insertion order.
 * Halts #TYPE_MISMATCH for a non-scalar key or keys of two kinds, and
 * #INVALID_INPUT for a duplicate key.
 */
export function createMap(
  entries: readonly (readonly [RillValue, RillValue])[]
): RillMap {
  const fault = mapEntryFault(entries);
  if (fault !== undefined) {
    throwTypeHalt({ fn: 'createMap' }, fault.code, fault.message, 'runtime');
  }
  const typed: (readonly [RillMapKey, RillValue])[] = [];
  for (const [key, value] of entries) {
    if (isMapKey(key)) typed.push([key, value]);
  }
  return freezeMap(typed);
}

/** Create tuple from entries array (positional, preserves order) */
export function createTuple(entries: RillValue[]): RillTuple {
  return Object.freeze({ __rill_tuple: true, entries: [...entries] });
}

/**
 * Create vector from Float32Array with model name.
 * @throws {RuntimeError} RILL-R074 if data.length is 0 (zero-dimension vectors not allowed)
 */
export function createVector(data: Float32Array, model: string): RillVector {
  if (data.length === 0) {
    throw new RuntimeError(
      ERROR_IDS.RILL_R074,
      'Vector data must have at least one dimension'
    );
  }
  return { __rill_vector: true, data, model };
}

/**
 * Create an empty collection value matching the given TypeStructure.
 * Callers check `hasCollectionFields` first, so the type is dict, ordered, or
 * tuple; the trailing `{}` for any other kind is unreachable from those
 * callers.
 */
export function emptyForType(type: TypeStructure): RillValue {
  if (type.kind === 'dict') return {};
  if (type.kind === 'ordered') return createOrdered([]);
  if (type.kind === 'tuple') return createTuple([]);
  return {};
}

/** Halt for re-iterating a consumed or stale stream step; flagged so invokeStream treats it as a clean end. */
function throwAlreadyConsumed(): never {
  const message = 'Stream already consumed; cannot re-iterate';
  throwFatalHostHalt(
    { fn: 'next', preserveHostShape: true },
    ERROR_ATOMS[ERROR_IDS.RILL_R002],
    message,
    { alreadyConsumed: true }
  );
}

/**
 * Create a RillStream from an AsyncIterable of chunks and a resolve function.
 *
 * The stream is a linked-list of steps. Each `.next` call advances to the
 * next chunk. Once exhausted, `done` becomes true and re-iteration throws
 * RILL-R002. The `resolve` function is called after chunk exhaustion (or on
 * direct invocation) and caches its result for idempotent access.
 *
 * @throws {RuntimeError} RILL-R003 if chunks is not an AsyncIterable
 * @throws {RuntimeError} RILL-R003 if resolve is not a function
 */
export function createRillStream(options: {
  chunks: AsyncIterable<RillValue>;
  resolve: () => Promise<RillValue>;
  dispose?: (() => void) | undefined;
  chunkType?: TypeStructure | undefined;
  retType?: TypeStructure | undefined;
}): RillStream {
  const { chunks, resolve, dispose, chunkType, retType } = options;

  // Validate chunks is AsyncIterable
  if (
    chunks === null ||
    chunks === undefined ||
    typeof chunks[Symbol.asyncIterator] !== 'function'
  ) {
    throw new RuntimeError(
      ERROR_IDS.RILL_R003,
      'createRillStream requires AsyncIterable chunks'
    );
  }

  // Validate resolve is a function
  if (typeof resolve !== 'function') {
    throw new RuntimeError(
      ERROR_IDS.RILL_R003,
      'createRillStream requires resolve function'
    );
  }

  const fromHost = !isRillChunks(chunks);
  const iterator = chunks[Symbol.asyncIterator]();
  let chunkCount = 0;
  let exhausted = false;
  let disposed = false;
  let cachedResolution: { value: RillValue } | undefined;

  /** Idempotent resolve wrapper that caches the resolution value. */
  async function resolveOnce(): Promise<RillValue> {
    if (cachedResolution !== undefined) return cachedResolution.value;
    const value = await resolve();
    cachedResolution = { value };
    return value;
  }

  /** Build a stream step from an iterator result. */
  function makeStep(
    iterResult: IteratorResult<RillValue, undefined>
  ): RillStream {
    if (iterResult.done === true) {
      exhausted = true;
      if (!disposed && dispose) {
        disposed = true;
        try {
          dispose();
        } catch (err) {
          // Propagate dispose errors as RILL-R002. Wrapping
          // ensures the throw is a fatal RuntimeHaltSignal rather
          // than a plain Error that the extension-boundary reshape
          // would convert to #R999.
          if (
            err instanceof RuntimeError ||
            err instanceof RuntimeHaltSignal ||
            err instanceof ControlSignal
          )
            throw err;
          const message = err instanceof Error ? err.message : String(err);
          throwFatalHostHalt(
            { fn: 'dispose', preserveHostShape: true },
            ERROR_ATOMS[ERROR_IDS.RILL_R002],
            message
          );
        }
      }
      const doneStep: RillStream = runtimeStep({
        __rill_stream: true,
        done: true,
        next: internalCallable(() => {
          throwAlreadyConsumed();
        }),
      });
      return doneStep;
    }
    let stale = false;
    const advance = internalCallable(async (_args, ctx) => {
      if (stale) {
        throwAlreadyConsumed();
      }
      if (exhausted) {
        throwAlreadyConsumed();
      }
      stale = true;
      const next = await iterator.next();
      notifyActivity(ctx.activityListeners);
      return makeStep(next);
    });
    if (fromHost) markHostChunkStep(advance.fn, chunkCount);
    chunkCount++;
    const step: RillStream = {
      __rill_stream: true,
      done: false,
      value: iterResult.value,
      next: advance,
    };
    return fromHost ? step : runtimeStep(step);
  }

  // Build initial step: eagerly fetch the first chunk
  // The stream object itself is a "pending" step that advances on first .next call
  let initialized = false;
  const stream: RillStream = runtimeStep({
    __rill_stream: true,
    done: false,
    next: internalCallable(async (_args, ctx) => {
      if (initialized) {
        throwAlreadyConsumed();
      }
      initialized = true;
      const first = await iterator.next();
      notifyActivity(ctx.activityListeners);
      return makeStep(first);
    }),
  });

  // Attach resolve as a hidden property for runtime access
  Object.defineProperty(stream, '__rill_stream_resolve', {
    value: resolveOnce,
    enumerable: false,
  });

  // Mark this object as the pending head so brand-shape checks can
  // distinguish it from produced/done steps. Identity-only: never read
  // to gate resolution or to advance/stale a step.
  Object.defineProperty(stream, '__rill_stream_head', {
    value: true,
    enumerable: false,
  });

  if (dispose) {
    Object.defineProperty(stream, '__rill_stream_dispose', {
      value: () => {
        if (!disposed) {
          disposed = true;
          dispose();
        }
      },
      enumerable: false,
    });
  }

  if (chunkType) {
    Object.defineProperty(stream, '__rill_stream_chunk_type', {
      value: chunkType,
      enumerable: false,
    });
  }

  if (retType) {
    Object.defineProperty(stream, '__rill_stream_ret_type', {
      value: retType,
      enumerable: false,
    });
  }

  return stream;
}

/**
 * Copy a RillValue.
 * Primitives and immutable compound values return the same reference.
 * Mutable values (list, dict) copy recursively.
 * Iterators return the same reference (not meaningfully copyable).
 */
export function copyValue(value: RillValue): RillValue {
  if (value === null || typeof value !== 'object') return value;
  // Immutable compound types
  if (
    isTuple(value) ||
    isOrdered(value) ||
    isMap(value) ||
    isVector(value) ||
    isTypeValue(value) ||
    isCallable(value)
  )
    return value;
  // field_descriptor: immutable
  if (isFieldDescriptor(value)) return value;
  // Mutable list (Array but not tuple/ordered — those were checked above)
  if (Array.isArray(value)) return value.map(copyValue);
  // Iterator: mutable but opaque — return same reference
  if (isIterator(value)) return value;
  // Stream: immutable — return same reference
  if (isStream(value)) return value;
  // Mutable dict
  if (!isDict(value)) return value;
  const copy: Record<string, RillValue> = {};
  for (const [k, v] of Object.entries(value))
    setDictField(copy, k, copyValue(v));
  return copy;
}

/**
 * Run a stream's idempotent dispose hook, if present. No-op when the stream
 * carries no hook. Halt and control-flow signals propagate unchanged; any
 * other error becomes a fatal RILL-R002 halt carrying the error's message.
 */
export function invokeStreamDispose(
  stream: RillStream,
  site: TypeHaltSite
): void {
  const fields: Record<string, unknown> = stream;
  const hook = fields['__rill_stream_dispose'];
  if (typeof hook !== 'function') return;
  try {
    Reflect.apply(hook, undefined, []);
  } catch (e) {
    if (e instanceof RuntimeHaltSignal || e instanceof ControlSignal) {
      throw e;
    }
    throwFatalHostHalt(
      site,
      ERROR_ATOMS[ERROR_IDS.RILL_R002],
      e instanceof Error ? e.message : String(e)
    );
  }
}

/**
 * Release `stream` while a halt is propagating. A dispose failure is dropped
 * here, so the script and the host see the halt that caused the release.
 */
export function releaseStreamAfterHalt(
  stream: RillStream,
  site: TypeHaltSite
): void {
  try {
    invokeStreamDispose(stream, site);
  } catch (e) {
    if (e instanceof ControlSignal) throw e;
    // The halt already propagating is the one to report.
  }
}
