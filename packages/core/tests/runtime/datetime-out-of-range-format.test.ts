/**
 * Regression tests for out-of-range datetime formatting (#284).
 *
 * A datetime whose `unix` value falls outside the ECMAScript
 * representable range (±8.64e15 ms) previously let
 * `new Date(unix).toISOString()` throw a raw JS `RangeError` from the
 * format/serialize paths. Being a plain JS error rather than a rill
 * halt, it crossed `guard`/`retry` and crashed the host.
 *
 * The format and serialize protocol methods now raise a catchable
 * `#INVALID_INPUT` halt instead, so `guard` recovers it and `.!` is true.
 * A script cannot construct such a value, so a host variable supplies it.
 */

import { describe, expect, it } from 'vitest';
import { run } from '../helpers/runtime.js';

const OUT_OF_RANGE = 8_640_000_000_000_001; // one ms past the +limit

const holding = (unix: number) => ({
  variables: { d: { __rill_datetime: true, unix } },
});

describe('out-of-range datetime formatting (#284)', () => {
  it('interpolating an out-of-range datetime halts catchably (guard catches it)', async () => {
    const result = await run(
      'guard { "{$d}" } => $r\n$r.!',
      holding(OUT_OF_RANGE)
    );
    // guard recovered the halt into an invalid; $r.! is true
    expect(result).toBe(true);
  });

  it('does not escape guard as a raw RangeError', async () => {
    // If the halt were a raw RangeError it would reject here instead of
    // resolving through guard.
    await expect(
      run('guard { "{$d}" } => $r\n$r.!message', holding(OUT_OF_RANGE))
    ).resolves.toContain('representable range');
  });

  it('a negative out-of-range datetime also halts catchably', async () => {
    const result = await run(
      'guard { "{$d}" } => $r\n$r.!',
      holding(-OUT_OF_RANGE)
    );
    expect(result).toBe(true);
  });

  it('a normal datetime still formats correctly', async () => {
    const result = await run('"{datetime("2026-03-13T08:00:00Z")}"');
    expect(result).toBe('2026-03-13T08:00:00.000Z');
  });

  it('the representable boundary still formats', async () => {
    const result = await run(
      'datetime(...dict[unix: 8640000000000000]) => $d\n"{$d}"'
    );
    expect(result).toBe('+275760-09-13T00:00:00.000Z');
  });
});
