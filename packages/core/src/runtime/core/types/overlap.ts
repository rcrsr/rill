/**
 * Structural overlap
 *
 * Decides whether two type structures can describe a common value. Used by
 * comparison sites to halt on operands that can never be equal.
 *
 * Import constraints:
 * - Imports from ./operations.js, ./structures.js, ./halt.js, ./registrations.js,
 *   ./guards.js, ./dict-keys.js, ./held-block.js, ./status.js
 * - carriedListElement serves only the list membership gates; element reads
 *   of an undeclared collection carry no type
 */

import {
  ANY_STRUCTURE,
  compareStructuredFields,
  formatStructure,
  inferOpenStructure,
  inferStructure,
  type FieldComparisonCallbacks,
} from './operations.js';
import {
  accessHaltGate,
  RuntimeHaltSignal,
  throwTypeHalt,
  type TypeHaltSite,
} from './halt.js';
import { rejectHeldEntries } from './held-block.js';
import { setDictField } from './dict-keys.js';
import {
  isAtom,
  isMap,
  isOrdered,
  isPlainDict,
  isStructureKind,
  isTuple,
  scalarKindOf,
} from './guards.js';
import { isInvalid } from './status.js';
import { deepEquals, inferType } from './registrations.js';
import type { RillFieldDef, RillValue, TypeStructure } from './structures.js';

/** A comparison operand: its value and the type it was declared with, if any. */
export interface Carried {
  readonly value: RillValue;
  readonly declared?: TypeStructure | undefined;
  /** The list whose inferred element type `declared` states. */
  readonly elementOf?: RillValue | undefined;
}

/** The kind a structure is judged by; a literal reads as its value's kind. */
function overlapKind(s: TypeStructure): string {
  if (s.kind !== 'literal') return s.kind;
  if (!isStructureKind(s, 'literal')) return s.kind;
  return scalarKindOf(s.value) ?? s.kind;
}

/**
 * Overlap of keyed fields: shared fields overlap, and a field only one side
 * names must carry a default.
 */
function fieldsOverlap(
  aFields: Record<string, RillFieldDef>,
  bFields: Record<string, RillFieldDef>
): boolean {
  for (const [key, aField] of Object.entries(aFields)) {
    const bField = Object.hasOwn(bFields, key) ? bFields[key] : undefined;
    if (bField === undefined) {
      if (aField.defaultValue === undefined) return false;
    } else if (!overlaps(aField.type, bField.type)) return false;
  }
  for (const [key, bField] of Object.entries(bFields)) {
    if (!Object.hasOwn(aFields, key) && bField.defaultValue === undefined) {
      return false;
    }
  }
  return true;
}

/** Overlap of positional elements: common prefix overlaps, extras are defaulted. */
function positionsOverlap(a: RillFieldDef[], b: RillFieldDef[]): boolean {
  const shared = Math.min(a.length, b.length);
  for (let i = 0; i < shared; i++) {
    const aField = a[i];
    const bField = b[i];
    if (aField === undefined || bField === undefined) return false;
    if (!overlaps(aField.type, bField.type)) return false;
  }
  return a
    .slice(shared)
    .concat(b.slice(shared))
    .every((f) => f.defaultValue !== undefined);
}

/** Overlap of ordered fields: matched by name, order ignored. */
function orderedOverlap(a: RillFieldDef[], b: RillFieldDef[]): boolean {
  const toRecord = (fields: RillFieldDef[]): Record<string, RillFieldDef> => {
    const out: Record<string, RillFieldDef> = {};
    for (const f of fields) setDictField(out, f.name ?? '', f);
    return out;
  };
  return fieldsOverlap(toRecord(a), toRecord(b));
}

const OVERLAP_CALLBACKS: FieldComparisonCallbacks<boolean> = {
  onBothEmpty: () => true,
  onFieldPresenceMismatch: () => true,
  onDictFields: (a, b) => fieldsOverlap(a, b),
  onTupleElements: (a, b) => positionsOverlap(a, b),
  onOrderedFields: (a, b) => orderedOverlap(a, b),
};

function overlaps(a: TypeStructure, b: TypeStructure): boolean {
  if (a.kind === 'any' || b.kind === 'any') return true;
  if (isStructureKind(a, 'union')) {
    return a.members.some((m) => overlaps(m, b));
  }
  if (isStructureKind(b, 'union')) return overlaps(b, a);

  const kind = overlapKind(a);
  if (kind !== overlapKind(b)) return false;
  if (isStructureKind(a, 'literal') && isStructureKind(b, 'literal')) {
    return deepEquals(a.value, b.value);
  }

  if (isStructureKind(a, 'list') && isStructureKind(b, 'list')) {
    return overlaps(a.element ?? { kind: 'any' }, b.element ?? { kind: 'any' });
  }
  if (isStructureKind(a, 'map') && isStructureKind(b, 'map')) {
    return (
      overlaps(a.key ?? ANY_STRUCTURE, b.key ?? ANY_STRUCTURE) &&
      overlaps(a.value ?? ANY_STRUCTURE, b.value ?? ANY_STRUCTURE)
    );
  }
  if (kind === 'dict' || kind === 'tuple' || kind === 'ordered') {
    return compareStructuredFields(a, b, OVERLAP_CALLBACKS, true);
  }
  return true;
}

/**
 * True when some value could satisfy both structures. Pure, symmetric,
 * total. A literal is judged by the kind of its value. A dict key present on
 * one side only must be defaulted.
 */
export function structureOverlaps(a: TypeStructure, b: TypeStructure): boolean {
  return overlaps(a, b);
}

/**
 * The type a value carries: its declared type, else inferred, else its bare
 * kind. When the other operand is declared, an undeclared scalar (atom,
 * string, number, bool) is judged by its own literal type, so a closed set
 * rejects a value outside it.
 */
function carriedStructure(
  value: RillValue,
  declared?: TypeStructure,
  otherDeclared: boolean = false,
  infer: (value: RillValue) => TypeStructure = inferStructure
): TypeStructure {
  if (declared !== undefined) return declared;
  if (
    otherDeclared &&
    (typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean' ||
      isAtom(value))
  ) {
    return { kind: 'literal', value };
  }
  try {
    return infer(value);
  } catch (e) {
    if (!(e instanceof RuntimeHaltSignal)) throw e;
    return { kind: inferType(value) };
  }
}

/**
 * Element type of the list a value carries (declared, else inferred from its
 * contents); undefined when the value carries no list type or its element is
 * `any`. Membership gates only: ordinary element reads carry nothing.
 */
export function carriedListElement(
  value: RillValue,
  declared: TypeStructure | undefined
): TypeStructure | undefined {
  const s = carriedStructure(value, declared);
  if (!isStructureKind(s, 'list')) return undefined;
  const element = s.element;
  return element === undefined || element.kind === 'any' ? undefined : element;
}

/**
 * The structure to print for an operand. An undeclared scalar was wrapped as
 * a literal only to be judged; print its kind so the halt never carries the
 * value itself.
 */
function messageStructure(
  operand: Carried,
  structure: TypeStructure
): TypeStructure {
  if (operand.declared === undefined && isStructureKind(structure, 'literal')) {
    return { kind: inferType(operand.value) };
  }
  return structure;
}

/**
 * The structure an operand is judged by when every invalid value in it reads
 * as `any`, including an invalid operand with a declared type.
 */
function maskedStructure(
  operand: Carried,
  otherDeclared: boolean
): TypeStructure {
  if (operand.elementOf !== undefined) {
    const list = inferOpenStructure(operand.elementOf);
    return (
      (isStructureKind(list, 'list') ? list.element : undefined) ??
      ANY_STRUCTURE
    );
  }
  if (isInvalid(operand.value)) return ANY_STRUCTURE;
  return carriedStructure(
    operand.value,
    operand.declared,
    otherDeclared,
    inferOpenStructure
  );
}

/** Containers already searched, with the invalid value found in each. */
const searched = new WeakMap<
  object,
  { readonly held: RillValue | undefined }
>();

/** The first invalid value in `value`, depth-first; undefined when none. */
function firstInvalid(value: RillValue): RillValue | undefined {
  if (isInvalid(value)) return value;
  if (typeof value !== 'object' || value === null) return undefined;
  const known = searched.get(value);
  if (known !== undefined) return known.held;
  const held = firstInvalidEntry(value);
  searched.set(value, { held });
  return held;
}

function firstInvalidEntry(value: RillValue): RillValue | undefined {
  let entries: readonly RillValue[] = [];
  if (Array.isArray(value)) entries = value;
  else if (isTuple(value)) entries = value.entries;
  else if (isOrdered(value) || isMap(value)) {
    entries = value.entries.map(([, entry]): RillValue => entry);
  } else if (isPlainDict(value)) entries = Object.values(value);
  for (const entry of entries) {
    const found = firstInvalid(entry);
    if (found !== undefined) return found;
  }
  return undefined;
}

/**
 * Raise the held halt when invalid values are the sole reason the operands'
 * types cannot overlap.
 */
function gateOverlapMismatch(
  left: Carried,
  right: Carried,
  site: TypeHaltSite
): void {
  const l = maskedStructure(left, right.declared !== undefined);
  const r = maskedStructure(right, left.declared !== undefined);
  if (!overlaps(l, r)) return;
  const held =
    firstInvalid(left.elementOf ?? left.value) ??
    firstInvalid(right.elementOf ?? right.value);
  if (held !== undefined) accessHaltGate(held, site);
}

/**
 * Halt `#TYPE_MISMATCH` (non-catchable) when the operands' types cannot overlap.
 * A dict key present on one side only must be defaulted, whether or not an
 * operand carries a declared type. When invalid values are the sole reason for
 * the mismatch, raises the held halt (catchable) instead.
 */
export function requireOverlap(
  left: Carried,
  right: Carried,
  site: TypeHaltSite,
  op: string
): void {
  rejectHeldEntries(left.value, op, site, 'deep');
  rejectHeldEntries(right.value, op, site, 'deep');
  const l = carriedStructure(
    left.value,
    left.declared,
    right.declared !== undefined
  );
  const r = carriedStructure(
    right.value,
    right.declared,
    left.declared !== undefined
  );
  if (overlaps(l, r)) return;
  gateOverlapMismatch(left, right, site);
  const lt = formatStructure(messageStructure(left, l));
  const rt = formatStructure(messageStructure(right, r));
  throwTypeHalt(
    site,
    'TYPE_MISMATCH',
    `Cannot compare ${lt} with ${rt} using ${op}`,
    'runtime',
    { expectedType: lt, actualType: rt }
  );
}
