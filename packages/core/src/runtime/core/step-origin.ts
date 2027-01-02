/**
 * Where a stream or iterator step comes from. A step the runtime builds over
 * rill values is not walked again; one that carries a host value is checked as
 * a function result is.
 *
 * Imports nothing from `callable.ts` at run time, so `createRillStream` can use
 * it.
 */

import type { ApplicationCallable, CallableFn } from './callable.js';
import { isCallable, isStream } from './types/guards.js';
import type { RillValue } from './types/structures.js';

const rillChunkSources = new WeakSet<object>();
const hostChunkIndexes = new WeakMap<CallableFn, number>();
const runtimeSteps = new WeakSet<object>();

/** Mark `chunks` as produced by a script stream body. */
export function markRillChunks(chunks: AsyncIterable<unknown>): void {
  rillChunkSources.add(chunks);
}

/** True when `chunks` was marked by {@link markRillChunks}. */
export function isRillChunks(chunks: AsyncIterable<unknown>): boolean {
  return rillChunkSources.has(chunks);
}

/** Record that the step whose `.next` runs `fn` holds host chunk `index`. */
export function markHostChunkStep(fn: CallableFn, index: number): void {
  hostChunkIndexes.set(fn, index);
}

/** Chunk index of the host stream step whose `.next` runs `fn`, if it is one. */
function hostChunkIndex(fn: CallableFn): number | undefined {
  return hostChunkIndexes.get(fn);
}

function isNativeCallable(
  value: RillValue
): value is RillValue & ApplicationCallable {
  return isCallable(value) && 'kind' in value && value.kind === 'application';
}

/** `fn` of a step's `.next`, when it is a native function. */
function nativeNext(next: RillValue | undefined): CallableFn | undefined {
  return next !== undefined && isNativeCallable(next) ? next.fn : undefined;
}

/**
 * Mark `step` as built by the runtime over rill values. The mark is on the
 * object, so a host's copy of the step is walked as its own value.
 */
export function runtimeStep<T extends object>(step: T): T {
  runtimeSteps.add(step);
  return step;
}

/** True when `step` was marked by {@link runtimeStep}. */
export function isRuntimeStep(step: object): boolean {
  return runtimeSteps.has(step);
}

/** Subject of a halt message about the value a host step holds. */
function stepSubject(step: RillValue & Record<string, unknown>): string {
  if (!isStream(step)) return 'Iterator value holds';
  const fn = nativeNext(step['next']);
  const index = fn === undefined ? undefined : hostChunkIndex(fn);
  return index === undefined
    ? 'Stream chunk holds'
    : `Stream chunk at index ${index} holds`;
}

/**
 * Walks one field of a step. `subject` names the step, and is set only for the
 * value the step holds.
 */
export type StepFieldWalker = (
  child: unknown,
  field: string,
  subject: string | undefined
) => unknown;

/**
 * Copy `step` with its prototype and its own properties, the non-enumerable
 * stream hooks included. Data properties are left replaceable, since the host
 * may have frozen the original.
 */
function copyStep(step: object): Record<string, unknown> {
  const descriptors = Object.getOwnPropertyDescriptors(step);
  for (const descriptor of Object.values(descriptors)) {
    descriptor.configurable = true;
    if ('value' in descriptor) descriptor.writable = true;
  }
  const copy: Record<string, unknown> = {};
  Object.setPrototypeOf(copy, Reflect.getPrototypeOf(step));
  return Object.defineProperties(copy, descriptors);
}

/** Fields every step exposes, which a class instance may inherit. */
const STEP_FIELDS = ['value', 'done', 'next'] as const;

/**
 * Walk the fields of a host stream or iterator step as a function result's are
 * walked. A finished step needs no value, so a null or undefined one stays.
 * Returns the step, or a copy holding whatever the walk converted.
 *
 * The copy holds every walked field as its own data property, since a getter
 * over a private field does not work on a copy.
 */
export function walkStep(
  step: RillValue & Record<string, unknown>,
  walk: StepFieldWalker
): unknown {
  const fields = new Set(Object.keys(step));
  // A step field may be inherited or non-enumerable.
  for (const field of STEP_FIELDS) if (field in step) fields.add(field);
  const walked: [string, unknown][] = [];
  let converted = false;
  for (const field of fields) {
    const before = step[field];
    const isHeld = field === 'value';
    if (isHeld && step['done'] === true && (before ?? null) === null) {
      walked.push([field, before]);
      continue;
    }
    const after = walk(before, field, isHeld ? stepSubject(step) : undefined);
    if (after !== before) converted = true;
    walked.push([field, after]);
  }
  if (!converted) return step;
  const copy = copyStep(step);
  for (const [field, value] of walked) {
    Object.defineProperty(copy, field, {
      value,
      enumerable:
        Object.getOwnPropertyDescriptor(step, field)?.enumerable ?? true,
      writable: true,
      configurable: true,
    });
  }
  return copy;
}
