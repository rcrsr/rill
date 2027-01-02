/**
 * Regression tests for datetime named-component error clarity and ISO
 * offset validity (triage follow-ups from #431 items (b) and (c)).
 *
 * (b) `datetime(...dict[year: 2024])` omits `month`, and the named-component
 * validation previously reported this as `Invalid datetime component month:
 * type(null)`, which reads as if a literal null had been passed rather than
 * the component simply being missing. The halt message now distinguishes
 * "not provided" from "provided with the wrong type".
 *
 * (c) `.iso(offset)` (and `.local_iso` via a host-set `ctx.timezone`) built
 * the `+HH:MM`/`-HH:MM` suffix without checking that the offset magnitude
 * fits within a 2-digit hour field. An offset of 30 hours silently produced
 * an invalid ISO 8601 string like `...+30:00` instead of halting.
 */

import { describe, expect, it } from 'vitest';
import { run } from '../helpers/runtime.js';
import { expectHalt } from '../helpers/halt.js';

describe('datetime named-component missing-vs-wrong-type messages (#431b)', () => {
  it('missing month reports it as not provided, not as a null value', async () => {
    await expectHalt(() => run('guard { datetime(...dict[year: 2024]) }'), {
      code: 'INVALID_INPUT',
      messagePattern: /^(?!.*type\(null\)).*month/,
    });
  });

  it('missing day reports it as not provided, not as a null value', async () => {
    await expectHalt(
      () => run('guard { datetime(...dict[year: 2024, month: 3]) }'),
      { code: 'INVALID_INPUT', messagePattern: /^(?!.*type\(null\)).*day/ }
    );
  });

  it('a wrong-typed month still reports the offending value', async () => {
    await expectHalt(
      () =>
        run('guard { datetime(...dict[year: 2024, month: "march", day: 1]) }'),
      { code: 'TYPE_MISMATCH', messagePattern: 'month' }
    );
  });

  it('a fully-specified named-component datetime still constructs normally', async () => {
    const result = await run(
      'datetime(...dict[year: 2024, month: 3, day: 15]) => $d\n"{$d}"'
    );
    expect(result).toBe('2024-03-15T00:00:00.000Z');
  });
});

describe('.iso()/.local_iso offset validity (#431c)', () => {
  it('.iso(30) halts instead of returning an invalid offset suffix', async () => {
    await expectHalt(() => run('guard { now() -> .iso(30) }'), {
      code: 'INVALID_INPUT',
    });
  });

  it('.iso(30) does not yield a raw, malformed ISO string', async () => {
    await expectHalt(
      () => run('guard { datetime(...dict[unix: 0]) -> .iso(30) }'),
      { code: 'INVALID_INPUT', messagePattern: 'offset' }
    );
  });

  it('.iso(-30) also halts (negative magnitude out of range)', async () => {
    await expectHalt(() => run('guard { now() -> .iso(-30) }'), {
      code: 'INVALID_INPUT',
    });
  });

  it('.iso() with an in-range offset still formats correctly', async () => {
    const result = await run('datetime(...dict[unix: 0]) -> .iso(5)');
    expect(result).toBe('1970-01-01T05:00:00+05:00');
  });

  it('recovers .local_iso when the host timezone offset is out of range', async () => {
    const result = await run('guard { now() -> .local_iso } => $r\n$r.!', {
      timezone: 30,
    });
    expect(result).toBe(true);
  });
});

describe('duration/datetime argument type halts', () => {
  const cases: [string, string, string][] = [
    ['duration(...dict[years: "x"])', 'TYPE_MISMATCH', 'duration'],
    [
      'datetime(1.5)',
      'TYPE_MISMATCH',
      'datetime input must be a string, got number',
    ],
    [
      'datetime(...dict[year: 2024, month: 1, day: 1, hour: "x"])',
      'TYPE_MISMATCH',
      'Invalid datetime component hour: x',
    ],
    ['duration(...dict[years: -1])', 'INVALID_INPUT', 'duration'],
    [
      'datetime(...dict[year: 2024.5, month: 1, day: 1])',
      'INVALID_INPUT',
      'Invalid datetime component year: 2024.5',
    ],
    [
      'datetime(...dict[year: 2024, month: 13, day: 1])',
      'INVALID_INPUT',
      'Invalid datetime component month: 13',
    ],
  ];

  for (const [expr, code, messagePattern] of cases) {
    it(`halts ${expr} past guard with #${code}`, async () => {
      await expectHalt(() => run(`guard { ${expr} }`), {
        code,
        messagePattern,
      });
    });
  }
});

describe('duration ordering compare halt', () => {
  const expr = 'duration("1y") < duration("1d")';

  it('escapes guard with RILL_R002 and the calendar-component message', async () => {
    await expectHalt(() => run(`guard { ${expr} }`), {
      code: 'RILL_R002',
      messagePattern:
        /^Cannot order durations with different calendar components$/,
    });
  });
});
