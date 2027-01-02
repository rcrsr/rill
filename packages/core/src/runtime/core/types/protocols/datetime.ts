/**
 * Datetime Protocol Module
 *
 * TypeDefinition for the 'datetime' built-in type.
 * Allowed imports: ../structures.js, ../guards.js, ./shared.js,
 * ../operations.js, ../callable.js, ../halt.js, ../../../types.js
 *
 * MUST NOT import from ../registrations.js or sibling protocols/*.
 */

import type { RillValue } from '../structures.js';
import type { TypeDefinition } from './types.js';
import { isDatetime } from '../guards.js';
import { throwCatchableTypeHalt } from '../halt.js';
import { requireDatetime } from './shared.js';

// ============================================================
// RANGE GUARD
// ============================================================

/**
 * Maximum absolute millisecond value a JS `Date` can represent
 * (ECMAScript time-value limit: ±8,640,000,000,000,000 ms). Beyond it,
 * `new Date(unix).toISOString()` throws a raw `RangeError: Invalid time
 * value`, which — being a plain JS error, not a rill halt — escapes
 * `guard`/`retry` and crashes the host.
 */
const MAX_DATETIME_MS = 8_640_000_000_000_000;

/**
 * Raise a catchable rill halt for a datetime whose `unix` value falls
 * outside the representable range (or is non-finite / NaN). Callers must
 * invoke this before any `new Date(unix).toISOString()` so that an
 * out-of-range datetime surfaces as an `#INVALID_INPUT` invalid that
 * `guard`/`retry` can recover, rather than a raw `RangeError`.
 */
function assertRepresentable(unix: number, fn: string): void {
  if (!Number.isFinite(unix) || Math.abs(unix) > MAX_DATETIME_MS) {
    throwCatchableTypeHalt(
      { fn },
      'INVALID_INPUT',
      `Datetime unix value ${unix} is outside the representable range (±${MAX_DATETIME_MS} ms)`,
      'runtime',
      { unix }
    );
  }
}

// ============================================================
// FORMAT
// ============================================================

function formatDatetime(v: RillValue): string {
  const dt = isDatetime(v) ? v : requireDatetime(v, { fn: 'format-datetime' });
  assertRepresentable(dt.unix, 'format-datetime');
  return new Date(dt.unix).toISOString();
}

// ============================================================
// EQ
// ============================================================

function eqDatetime(a: RillValue, b: RillValue): boolean {
  if (!isDatetime(a) || !isDatetime(b)) return false;
  return a.unix === b.unix;
}

// ============================================================
// COMPARE
// ============================================================

function compareDatetime(a: RillValue, b: RillValue): number {
  const da = isDatetime(a)
    ? a
    : requireDatetime(a, { fn: 'compare-datetime' }, 'left operand');
  const db = isDatetime(b)
    ? b
    : requireDatetime(b, { fn: 'compare-datetime' }, 'right operand');
  return da.unix - db.unix;
}

// ============================================================
// SERIALIZE / DESERIALIZE
// ============================================================

/** Serialize datetime as ISO 8601 string with milliseconds. */
function serializeDatetime(v: RillValue): unknown {
  const dt = isDatetime(v)
    ? v
    : requireDatetime(v, { fn: 'serialize-datetime' });
  assertRepresentable(dt.unix, 'serialize-datetime');
  return new Date(dt.unix).toISOString();
}

/**
 * Deserialize ISO 8601 string to RillDatetime.
 * Accepts a string, parses via Date constructor.
 */
function deserializeDatetime(data: unknown): RillValue {
  if (typeof data !== 'string') {
    throwCatchableTypeHalt(
      { fn: 'deserialize-datetime' },
      'INVALID_INPUT',
      `Cannot deserialize ${typeof data} as datetime, expected ISO 8601 string`,
      'runtime',
      { actualType: typeof data }
    );
  }
  const ms = Date.parse(data);
  if (isNaN(ms)) {
    throwCatchableTypeHalt(
      { fn: 'deserialize-datetime' },
      'INVALID_INPUT',
      `Cannot deserialize invalid ISO 8601 string as datetime: ${data}`,
      'runtime'
    );
  }
  return { __rill_datetime: true, unix: ms };
}

// ============================================================
// TYPE DEFINITION
// ============================================================

export const datetimeType: TypeDefinition = {
  name: 'datetime',
  identity: (v: RillValue): boolean => isDatetime(v),
  isLeaf: true,
  immutable: true,
  methods: {},
  protocol: {
    format: formatDatetime,
    eq: eqDatetime,
    compare: compareDatetime,
    serialize: serializeDatetime,
    deserialize: deserializeDatetime,
  },
};
