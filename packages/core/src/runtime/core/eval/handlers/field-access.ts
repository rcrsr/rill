/**
 * Field Access Evaluation
 *
 * One locator and one projection serve every form that selects an element by
 * key or position. locateField decides whether a key selects an element and
 * returns it with the key a declared type projects from; projectLocated
 * projects that type through projectElement.
 *
 * Forms that read through readField (a variable chain and the method-chain
 * read of a bare field):
 * - Literal key: $data.field
 * - Variable key: $data.$key
 * - Existence checks (.?) locate without invoking anything
 *
 * A dict is keyed by strings only. dictSelectorKey is the one place that rule
 * is written: every form that selects from a plain dict by an evaluated
 * selector (variable key, bracket, `.?` checks, pipe selection) validates it
 * there, before any lookup, so a `??` default never masks a wrong-typed key.
 *
 * Forms that validate their own key and locate directly: bracket index
 * (variables.ts), pipe selection (element-dispatch.ts), literal list
 * dispatch (list-dispatch.ts), destructure (extraction.ts), and the own-field
 * method read (methods.ts).
 *
 * Callers, by concern:
 * - field forms and `.?`: evaluateVariableCarried and evaluateExistenceCheck
 *   in variables.ts
 * - bracket index: applyBracketIndexCarried in variables.ts
 * - own-field method read: evaluateMethod and locateOwnFieldRead in methods.ts
 * - pipe selection and hierarchical dispatch: element-dispatch.ts
 * - literal list dispatch: list-dispatch.ts
 * - destructure: extraction.ts
 * - legacy closure-call property chain: calls.ts
 *
 * @internal
 */

import type { SourceLocation, VariableNode } from '../../../../types.js';
import type {
  RillMap,
  RillMapKey,
  RillValue,
  TypeStructure,
} from '../../types/structures.js';
import type { Carried } from '../../types/declared.js';
import { pipeDeclaredOf, projectElement } from '../../types/declared.js';
import { inferType, formatValue } from '../../types/registrations.js';
import {
  isIterator,
  isMap,
  isMapKey,
  isOrdered,
  isStructureKind,
  isTuple,
  isTypeValue,
  mapKeyId,
  scalarKindOf,
} from '../../types/guards.js';
import type { ScalarKind } from '../../types/guards.js';
import { getVariable } from '../../context.js';
import {
  nonIntegerIndexMessage,
  throwIndexOutOfBounds,
} from '../../types/index-access.js';
import type { IndexKind } from '../../types/index-access.js';
import { isPropertyCallable } from '../../callable.js';
import type { RillCallable } from '../../callable.js';
import {
  accessHaltGate,
  throwFatalHostHalt,
  throwTypeHalt,
} from '../../types/halt.js';
import type { TypeHaltSite } from '../../types/halt.js';
import {
  readTypeProperty,
  throwMissingTypeProperty,
} from '../../types/type-properties.js';
import type { EvalState } from '../state.js';
import { ERROR_IDS, ERROR_ATOMS } from '../../../../error-registry.js';
import { getNodeLocation, isFieldReceiver, readOwnField } from '../shared.js';
import { invokeCallable } from './closures.js';
import { resolveSelected } from './code-block.js';

// ============================================================
// TYPES
// ============================================================

/**
 * A map key as a lookup key. The wrapper keeps a map's scalar key apart from a
 * spelled field name: a plain string reaching a map is a name and has none.
 */
interface MapKeyRef {
  readonly mapKey: RillMapKey;
}

/** A key that can address a field, position, or map entry. */
export type FieldKey = string | number | MapKeyRef;

function isMapKeyRef(key: FieldKey): key is MapKeyRef {
  return typeof key === 'object';
}

/** A key as halt messages word it: a map key by its formatted value. */
function describeKey(key: FieldKey): string {
  return isMapKeyRef(key) ? formatValue(key.mapKey) : String(key);
}

/** Why a lookup found nothing. */
export type FieldMiss =
  | 'absent'
  | 'out-of-range'
  | 'no-fields'
  | 'not-indexable'
  | 'non-integer';

/**
 * A located element. `key` is what a declared type projects from: the field
 * name, or the resolved non-negative position (a negative index already counted
 * from the end of the value). It is undefined where no declaration projects
 * (a type value's property, a map entry).
 */
export interface FoundField {
  readonly found: true;
  readonly value: RillValue;
  readonly key: string | number | undefined;
}

/** Outcome of locating a key on a receiver. */
export type FieldLocation =
  | FoundField
  | { readonly found: false; readonly miss: FieldMiss };

/** Options for one field read. */
export interface FieldReadRequest {
  /** Resolve a miss to a coalescible null instead of halting. */
  readonly allowMissing: boolean;
  readonly location: SourceLocation | undefined;
  /** Name of the calling evaluator, recorded on every halt. */
  readonly fn: string;
  /** Declared type of the receiver, used to project the element's type. */
  readonly receiverDeclared?: TypeStructure | undefined;
  /** Report a miss with the bracket read's halt, for `.$k`. */
  readonly bracketMiss?: boolean | undefined;
  /** Leave a selected held block unrun, for a pipe target that runs it. */
  readonly keepHeld?: boolean | undefined;
}

// ============================================================
// LOCATE
// ============================================================

/**
 * Validate a selector against a plain dict: only a string selects a field. Any
 * other type halts with a non-catchable type mismatch, ahead of the lookup, so a
 * `??` default cannot recover it.
 */
export function dictSelectorKey(
  selector: RillValue,
  site: TypeHaltSite
): string {
  if (typeof selector === 'string') return selector;
  accessHaltGate(selector, site);
  return throwTypeHalt(
    site,
    'TYPE_MISMATCH',
    `Dict key must be string, got ${inferType(selector)}`,
    'runtime',
    { expectedType: 'string', actualType: inferType(selector) }
  );
}

/**
 * Validate a bracket key against its receiver. Lists and tuples take a number,
 * ordered values a string or number, dicts a string, maps a scalar of the
 * kind their keys hold; every other receiver, and an iterator, cannot be
 * indexed. `receiverDeclared` is the receiver's declared type, if any; it
 * supplies the key kind of an empty map.
 *
 * This is the one selector validator for a map: selection, dispatch and
 * existence checks all reach it, so a wrong selector halts the same way in
 * each and `??` never masks it.
 */
export function bracketKey(
  receiver: RillValue,
  indexValue: RillValue,
  site: TypeHaltSite,
  receiverDeclared?: TypeStructure
): FieldKey {
  const reject = (message: string): never => {
    accessHaltGate(receiver, site);
    accessHaltGate(indexValue, site);
    return throwFatalHostHalt(site, ERROR_ATOMS[ERROR_IDS.RILL_R002], message);
  };
  const got = (): string => inferType(indexValue);
  if (Array.isArray(receiver)) {
    return typeof indexValue === 'number'
      ? indexValue
      : reject(`List index must be number, got ${got()}`);
  }
  if (isOrdered(receiver)) {
    return typeof indexValue === 'string' || typeof indexValue === 'number'
      ? indexValue
      : reject(`Ordered index must be string or number, got ${got()}`);
  }
  if (isTuple(receiver)) {
    return typeof indexValue === 'number'
      ? indexValue
      : reject(`Tuple index must be number, got ${got()}`);
  }
  if (isMap(receiver)) {
    return mapSelectorKey(receiver, indexValue, site, receiverDeclared);
  }
  // Must precede the dict case: an iterator is structurally a dict.
  if (isIterator(receiver)) return reject('Cannot index iterator');
  if (isFieldReceiver(receiver)) {
    // An invalid receiver is shaped like an empty dict; a string key reaches
    // the miss path, where a `??` default still applies.
    if (typeof indexValue !== 'string') accessHaltGate(receiver, site);
    return dictSelectorKey(indexValue, site);
  }
  return reject(`Cannot index ${inferType(receiver)}`);
}

/**
 * Validate a map selector: a scalar of the kind the map's keys hold. A
 * non-scalar, or a scalar of another kind, halts with a non-catchable type
 * mismatch ahead of the lookup. An empty map holds no kind: with a declared
 * map type it takes its key kind from that type, otherwise it accepts any
 * scalar and the lookup is a miss.
 */
function mapSelectorKey(
  receiver: RillMap,
  selector: RillValue,
  site: TypeHaltSite,
  receiverDeclared: TypeStructure | undefined
): MapKeyRef {
  const actual = scalarKindOf(selector);
  const heldKey = receiver.entries[0]?.[0];
  const expected =
    heldKey === undefined
      ? declaredKeyKind(receiverDeclared)
      : scalarKindOf(heldKey);
  if (
    actual !== undefined &&
    isMapKey(selector) &&
    actual === (expected ?? actual)
  ) {
    return { mapKey: selector };
  }
  accessHaltGate(selector, site);
  const got = inferType(selector);
  return throwTypeHalt(
    site,
    'TYPE_MISMATCH',
    `Map key must be ${expected ?? 'a scalar'}, got ${got}`,
    'runtime',
    { expectedType: expected ?? 'scalar', actualType: got }
  );
}

const SCALAR_KIND_NAMES: readonly ScalarKind[] = [
  'string',
  'number',
  'bool',
  'atom',
  'datetime',
  'duration',
];

/** The scalar key kind a declared map type fixes, if it fixes one. */
function declaredKeyKind(
  declared: TypeStructure | undefined
): ScalarKind | undefined {
  if (declared === undefined || !isStructureKind(declared, 'map')) {
    return undefined;
  }
  return declared.key === undefined ? undefined : keyKindOf(declared.key);
}

/**
 * The scalar kind of a key type: a scalar, a literal, or a union whose members
 * share one kind (construction rejects mixed kinds, so the first member's kind
 * stands for all).
 */
function keyKindOf(key: TypeStructure): ScalarKind | undefined {
  if (isStructureKind(key, 'literal')) return scalarKindOf(key.value);
  if (isStructureKind(key, 'union')) {
    const [first] = key.members;
    return first === undefined ? undefined : keyKindOf(first);
  }
  return SCALAR_KIND_NAMES.find((kind) => kind === key.kind);
}

/**
 * Lazily built key index per map. Maps are frozen (host-returned maps are
 * frozen at the boundary), so an index never goes stale; the WeakMap drops it
 * with the map.
 */
const MAP_INDEX = new WeakMap<RillMap, Map<string, RillValue>>();

function mapIndexOf(map: RillMap): Map<string, RillValue> {
  let index = MAP_INDEX.get(map);
  if (index === undefined) {
    index = new Map();
    for (const [held, value] of map.entries) index.set(mapKeyId(held), value);
    MAP_INDEX.set(map, index);
  }
  return index;
}

const NOT_FOUND = (miss: FieldMiss): FieldLocation => ({ found: false, miss });

function locatePosition(
  key: number,
  length: number,
  at: (position: number) => RillValue | undefined
): FieldLocation {
  if (!Number.isInteger(key)) return NOT_FOUND('non-integer');
  const position = key < 0 ? length + key : key;
  const value = position >= 0 && position < length ? at(position) : undefined;
  return value === undefined
    ? NOT_FOUND('out-of-range')
    : { found: true, value, key: position };
}

function locateOwnField(
  receiver: Record<string, RillValue>,
  key: string
): FieldLocation {
  const value = readOwnField(receiver, key);
  return value === undefined || value === null
    ? NOT_FOUND('absent')
    : { found: true, value, key };
}

/**
 * Find `key` on `receiver` without halting or invoking anything.
 *
 * Type values, ordered values and iterators resolve before the generic dict
 * rules, since each is also structurally a dict. A property-style callable is
 * returned as stored.
 */
export function locateField(receiver: RillValue, key: FieldKey): FieldLocation {
  if (isMap(receiver)) {
    // A map holds no named fields; only a wrapped key selects an entry.
    if (typeof key === 'string') return NOT_FOUND('no-fields');
    if (!isMapKeyRef(key)) return NOT_FOUND('not-indexable');
    const value = mapIndexOf(receiver).get(mapKeyId(key.mapKey));
    return value === undefined
      ? NOT_FOUND('absent')
      : { found: true, value, key: undefined };
  }
  if (isMapKeyRef(key)) return NOT_FOUND('not-indexable');
  if (isTypeValue(receiver)) {
    if (typeof key !== 'string') return NOT_FOUND('not-indexable');
    const property = readTypeProperty(receiver, key);
    return property === undefined
      ? NOT_FOUND('absent')
      : { found: true, value: property, key: undefined };
  }
  if (isOrdered(receiver)) {
    const entries = receiver.entries;
    if (typeof key === 'number') {
      return locatePosition(key, entries.length, (i) => entries[i]?.[1]);
    }
    const entry = entries.find(([name]) => name === key);
    return entry === undefined
      ? NOT_FOUND('absent')
      : { found: true, value: entry[1], key };
  }
  if (Array.isArray(receiver)) {
    if (typeof key === 'string') return NOT_FOUND('no-fields');
    return locatePosition(key, receiver.length, (i) => receiver[i]);
  }
  if (isTuple(receiver)) {
    const entries = receiver.entries;
    if (typeof key === 'string') return NOT_FOUND('no-fields');
    return locatePosition(key, entries.length, (i) => entries[i]);
  }
  if (isFieldReceiver(receiver)) {
    if (typeof key === 'string') return locateOwnField(receiver, key);
    return NOT_FOUND('not-indexable');
  }
  return typeof key === 'string'
    ? NOT_FOUND('no-fields')
    : NOT_FOUND('not-indexable');
}

/**
 * Locate `key` on `receiver`, or settle the miss. The one place that decides
 * whether a lookup miss recovers.
 *
 * Returns the found element. When `allowMissing` is set and the miss is
 * recoverable, returns undefined so the caller applies its default. Any other
 * miss goes to `onMiss`, which must halt.
 *
 * A miss recovers unless it is a fractional index, or the receiver is a dict
 * or stream read with a number key. Such a key is a wrong key, not an
 * absent one, so only an absent string key recovers on those receivers.
 */
export function locateOrRecover(
  receiver: RillValue,
  key: FieldKey,
  allowMissing: boolean,
  onMiss: (miss: FieldMiss) => never
): FoundField | undefined {
  const located = locateField(receiver, key);
  if (located.found) return located;
  const recovers =
    located.miss !== 'non-integer' &&
    (!isFieldReceiver(receiver) || typeof key === 'string');
  if (allowMissing && recovers) return undefined;
  return onMiss(located.miss);
}

// ============================================================
// READ
// ============================================================

/** Container kind and length of a positionally indexed receiver. */
function indexTarget(
  receiver: RillValue
): { readonly kind: IndexKind; readonly length: number } | undefined {
  if (Array.isArray(receiver)) {
    return { kind: 'List', length: receiver.length };
  }
  if (isOrdered(receiver)) {
    return { kind: 'Ordered', length: receiver.entries.length };
  }
  if (isTuple(receiver)) {
    return { kind: 'Tuple', length: receiver.entries.length };
  }
  return undefined;
}

function throwNotIndexable(receiver: RillValue, site: TypeHaltSite): never {
  return throwFatalHostHalt(
    site,
    ERROR_ATOMS[ERROR_IDS.RILL_R002],
    `Cannot index ${isIterator(receiver) ? 'iterator' : inferType(receiver)}`
  );
}

/** Halt with the invalid-input error for a fractional or non-finite index. */
export function throwNonIntegerIndex(
  receiver: RillValue,
  key: number,
  site: TypeHaltSite
): never {
  const target = indexTarget(receiver);
  if (target === undefined) return throwNotIndexable(receiver, site);
  return throwFatalHostHalt(
    site,
    'INVALID_INPUT',
    nonIntegerIndexMessage(target.kind, key)
  );
}

/** Halt for a miss other than a type-value property. */
export function throwFieldMiss(
  receiver: RillValue,
  key: FieldKey,
  miss: FieldMiss,
  site: TypeHaltSite,
  raw?: Record<string, unknown>
): never {
  const target = indexTarget(receiver);
  switch (miss) {
    case 'non-integer':
      return typeof key === 'number'
        ? throwNonIntegerIndex(receiver, key, site)
        : throwNotIndexable(receiver, site);
    case 'out-of-range':
      if (typeof key === 'number' && target !== undefined) {
        return throwIndexOutOfBounds(key, target.length, target.kind, site);
      }
      return throwNotIndexable(receiver, site);
    case 'no-fields':
      return throwFatalHostHalt(
        site,
        ERROR_ATOMS[ERROR_IDS.RILL_R003],
        `Cannot access field '${describeKey(key)}' on non-dict`
      );
    case 'absent': {
      const message = isMapKeyRef(key)
        ? `Undefined map key: ${formatValue(key.mapKey)}`
        : isOrdered(receiver)
          ? `Undefined ordered key: ${key}`
          : typeof key === 'string'
            ? `Dict has no field '${key}'`
            : `Undefined dict key: ${key}`;
      return throwFatalHostHalt(
        site,
        ERROR_ATOMS[ERROR_IDS.RILL_R009],
        message,
        raw ?? { key: isMapKeyRef(key) ? key.mapKey : key }
      );
    }
    default:
      return throwNotIndexable(receiver, site);
  }
}

/**
 * Halt for an absent dict key, as the bracket read words it. `raw` is the
 * halt's structured context; it defaults to the missing key.
 */
export function throwUndefinedDictKey(
  key: string | number,
  site: TypeHaltSite,
  raw?: Record<string, unknown>
): never {
  return throwFatalHostHalt(
    site,
    ERROR_ATOMS[ERROR_IDS.RILL_R009],
    `Undefined dict key: ${key}`,
    raw ?? { key }
  );
}

/**
 * Halt for a miss in a bracket read. A dict names a missing key `Undefined
 * dict key`, whatever the key type; any other receiver halts as throwFieldMiss.
 * Every form that selects by key reports its miss through this function.
 */
export function throwBracketMiss(
  receiver: RillValue,
  key: FieldKey,
  miss: FieldMiss,
  site: TypeHaltSite,
  raw?: Record<string, unknown>
): never {
  if (isFieldReceiver(receiver) && !isMapKeyRef(key)) {
    return throwUndefinedDictKey(key, site, raw);
  }
  return throwFieldMiss(receiver, key, miss, site, raw);
}

/** Declared type of a located element, projected from its receiver's type. */
export function projectLocated(
  receiverDeclared: TypeStructure | undefined,
  located: FoundField
): TypeStructure | undefined {
  return located.key === undefined
    ? undefined
    : projectElement(receiverDeclared, located.key);
}

/** Halt message for the removed `.params` property on a function. */
export const PARAMS_REMOVED_MESSAGE =
  'Property .params was removed; use .^type.annotations for parameter annotations and .^type.inner for parameter types';

/** True for a receiver whose property functions take it as `self`: a dict or ordered value. */
export function isComputedFieldReceiver(receiver: RillValue): boolean {
  return isFieldReceiver(receiver) || isOrdered(receiver);
}

/**
 * Arguments for a callable selected from `receiver`. A property callable
 * called with no arguments takes the receiver as its `self`; any other
 * callable, or a call that passes arguments, keeps the arguments as given.
 */
export function computedFieldArgs(
  callable: RillCallable,
  receiver: RillValue,
  args: (RillValue | undefined)[]
): (RillValue | undefined)[] {
  return isPropertyCallable(callable) &&
    args.length === 0 &&
    isComputedFieldReceiver(receiver)
    ? [receiver]
    : args;
}

/**
 * Read `key` from `receiver`, with the receiver's own halts on a miss.
 *
 * A property-style callable held in a dict or ordered field is invoked with
 * the receiver as `self` and its result takes its own type. Any other found value reports the element type projected
 * from the receiver's declared type; a type value's property projects nothing.
 */
export async function readField(
  s: EvalState,
  receiver: RillValue,
  key: FieldKey,
  request: FieldReadRequest
): Promise<Carried> {
  const site: TypeHaltSite = {
    location: request.location,
    sourceId: s.ctx.sourceId,
    fn: request.fn,
  };
  const located = locateOrRecover(
    receiver,
    key,
    request.allowMissing,
    (miss) => {
      if (request.bracketMiss === true) {
        return throwBracketMiss(receiver, key, miss, site);
      }
      if (miss === 'absent' && isTypeValue(receiver)) {
        return throwMissingTypeProperty(site, receiver, describeKey(key));
      }
      return throwFieldMiss(receiver, key, miss, site);
    }
  );
  if (located === undefined) return { value: null, declared: undefined };

  const stored = located.value;
  if (isComputedFieldReceiver(receiver) && isPropertyCallable(stored)) {
    // A host property function runs, with the receiver as its `self`.
    return {
      value: await invokeCallable(
        s,
        stored,
        computedFieldArgs(stored, receiver, []),
        request.location
      ),
      declared: undefined,
    };
  }
  if (request.keepHeld !== true) {
    // A held block runs with the enclosing `$`; any other value is returned.
    const resolved = await resolveSelected(
      s,
      stored,
      s.ctx.pipeValue,
      pipeDeclaredOf(s.ctx),
      request.location
    );
    if (resolved.ran) return { value: resolved.value, declared: undefined };
  }
  return {
    value: stored,
    declared: projectLocated(request.receiverDeclared, located),
  };
}

// ============================================================
// FORMS
// ============================================================

function siteFor(s: EvalState, node: VariableNode, fn: string): TypeHaltSite {
  return { location: getNodeLocation(s, node), sourceId: s.ctx.sourceId, fn };
}

/**
 * Evaluate field access using a variable as the key.
 * Resolves the variable by name and reads the resulting key from the
 * receiver. The key is validated and a miss reported exactly as the
 * bracket read `[$k]` does.
 *
 * @param s - Evaluator state
 * @param access - The field access node with variable name
 * @param value - The current value being accessed
 * @param node - The parent variable node for location info
 * @param allowMissing - Resolve a miss to null instead of halting
 * @param receiverDeclared - Declared type of the receiver, if any
 * @param keepHeld - Leave a selected held block unrun
 * @returns The field or element value with its projected declared type
 * @throws RuntimeHaltSignal (non-catchable) if the variable is undefined, the
 *   key has the wrong type, or the read misses without allowMissing
 */
export async function evaluateFieldAccessVariable(
  s: EvalState,
  access: {
    readonly kind: 'variable';
    readonly variableName: string | null;
  },
  value: RillValue,
  node: VariableNode,
  allowMissing: boolean,
  receiverDeclared?: TypeStructure,
  keepHeld?: boolean
): Promise<Carried> {
  const fn = 'evaluateFieldAccessVariable';
  let keyValue: RillValue | undefined;
  if (access.variableName === null) {
    // .$ (pipe variable as key)
    keyValue = s.ctx.pipeValue ?? undefined;
    if (keyValue === undefined) {
      throwFatalHostHalt(
        siteFor(s, node, fn),
        ERROR_ATOMS[ERROR_IDS.RILL_R005],
        `Pipe variable '$' is undefined`
      );
    }
  } else {
    // .$variable (named variable as key)
    keyValue = getVariable(s.ctx, access.variableName);
    if (keyValue === undefined) {
      throwFatalHostHalt(
        siteFor(s, node, fn),
        ERROR_ATOMS[ERROR_IDS.RILL_R005],
        `Variable '${access.variableName}' is undefined`
      );
    }
  }

  const key = bracketKey(
    value,
    keyValue,
    siteFor(s, node, fn),
    receiverDeclared
  );
  return await readField(s, value, key, {
    allowMissing,
    location: getNodeLocation(s, node),
    fn,
    receiverDeclared,
    bracketMiss: true,
    keepHeld,
  });
}
