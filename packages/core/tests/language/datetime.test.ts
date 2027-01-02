/* oxlint-disable vitest/no-standalone-expect -- tests are registered through rule(...).it, which the plugin does not recognise */
/**
 * Rill Language Tests: Datetime Type
 * Tests for datetime() constructor, now() function, datetime methods,
 * arithmetic, comparison, serialization, and error conditions.
 */

import { structureToTypeValue, toNative, type RillFunction } from '@rcrsr/rill';
import { describe, expect, it } from 'vitest';

import { rule } from '../helpers/rule.js';
import { run } from '../helpers/runtime.js';
import { expectHalt, expectHaltMessage } from '../helpers/halt.js';

// Fixed reference instant: 2026-03-13T08:00:00Z
const REF_ISO = '2026-03-13T08:00:00Z';
const REF_UNIX = 1773388800000; // Date.parse(REF_ISO)

describe('Rill Language: Datetime Type', () => {
  // ============================================================
  // 1. Construction
  // ============================================================

  describe('construction', () => {
    rule('datetime.from-string').it(
      'constructs from ISO 8601 string [AC-1]',
      async () => {
        const result = await run(`datetime("${REF_ISO}") -> .unix`);
        expect(result).toBe(REF_UNIX);
      }
    );

    rule('datetime.from-components', 'datetime.optional-fields').it(
      'constructs from named components [AC-5]',
      async () => {
        const result = await run(
          'datetime(...dict[year: 2026, month: 3, day: 13]) -> .iso()'
        );
        expect(result).toBe('2026-03-13T00:00:00Z');
      }
    );

    rule('datetime.from-unix').it(
      'constructs from unix ms [AC-6]',
      async () => {
        const result = await run('datetime(...dict[unix: 0]) -> .iso()');
        expect(result).toBe('1970-01-01T00:00:00Z');
      }
    );

    rule('datetime-calendar.gregorian').it(
      'constructs a two-digit year without century-remapping',
      async () => {
        const result = await run(
          'datetime(...dict[year: 50, month: 3, day: 13]) -> .year'
        );
        expect(result).toBe(50);
      }
    );

    it('round-trips a negative year through .iso() and datetime()', async () => {
      const result = await run(
        'datetime(...dict[year: -50, month: 6, day: 15]) -> .iso() => $iso\n' +
          'datetime($iso) -> .year'
      );
      expect(result).toBe(-50);
    });

    rule('datetime-calendar.year-text').it(
      'formats a negative year as a signed 6-digit extended year',
      async () => {
        const result = await run(
          'datetime(...dict[year: -50, month: 6, day: 15]) -> .iso()'
        );
        expect(result).toBe('-000050-06-15T00:00:00Z');
      }
    );

    it('round-trips a year >= 10000 through .iso() and datetime()', async () => {
      const result = await run(
        'datetime(...dict[year: 10000, month: 1, day: 1]) -> .iso() => $iso\n' +
          'datetime($iso) -> .year'
      );
      expect(result).toBe(10000);
    });

    rule('datetime-calendar.year-text').it(
      'formats a year >= 10000 as a signed 6-digit extended year',
      async () => {
        const result = await run(
          'datetime(...dict[year: 10000, month: 1, day: 1]) -> .iso()'
        );
        expect(result).toBe('+010000-01-01T00:00:00Z');
      }
    );

    it('rejects an unsigned extended-year date-only string as #INVALID_INPUT', async () => {
      await expectHalt(() => run('datetime("10000-01-01")'), {
        code: 'INVALID_INPUT',
      });
    });

    rule('datetime.from-naive').it(
      'an offset-less datetime-with-time string is anchored to UTC',
      async () => {
        const result = await run(
          'datetime("2026-03-13T08:00:00") -> .unix => $a\n' +
            'datetime("2026-03-13T08:00:00Z") -> .unix => $b\n' +
            '$a == $b'
        );
        expect(result).toBe(true);
      }
    );
  });

  // ============================================================
  // 2. Properties
  // ============================================================

  describe('properties', () => {
    rule('datetime.year.utc').it('returns .year', async () => {
      const result = await run(`datetime("${REF_ISO}") -> .year`);
      expect(result).toBe(2026);
    });

    rule('datetime.month.utc').it('returns .month', async () => {
      const result = await run(`datetime("${REF_ISO}") -> .month`);
      expect(result).toBe(3);
    });

    rule('datetime.day.utc').it('returns .day', async () => {
      const result = await run(`datetime("${REF_ISO}") -> .day`);
      expect(result).toBe(13);
    });

    rule('datetime.hour.utc').it('returns .hour', async () => {
      const result = await run(`datetime("${REF_ISO}") -> .hour`);
      expect(result).toBe(8);
    });

    rule('datetime.minute.utc').it('returns .minute', async () => {
      const result = await run(`datetime("${REF_ISO}") -> .minute`);
      expect(result).toBe(0);
    });

    rule('datetime.second.utc').it('returns .second', async () => {
      const result = await run(`datetime("${REF_ISO}") -> .second`);
      expect(result).toBe(0);
    });

    rule('datetime.ms.utc').it('returns .ms', async () => {
      const result = await run(`datetime("${REF_ISO}") -> .ms`);
      expect(result).toBe(0);
    });

    rule('datetime.unix.count').it(
      'returns .unix as UTC ms since epoch [AC-1]',
      async () => {
        const result = await run(`datetime("${REF_ISO}") -> .unix`);
        expect(result).toBe(REF_UNIX);
      }
    );

    rule('datetime.weekday.iso').it(
      'returns .weekday as integer 1-7 [AC-B3]',
      async () => {
        // 2026-03-13 is Friday -> weekday 5 (1=Mon, 7=Sun)
        const result = await run(`datetime("${REF_ISO}") -> .weekday`);
        expect(result).toBe(5);
      }
    );

    rule('datetime.weekday.iso').it(
      'returns .weekday 1 for Monday',
      async () => {
        // 2026-03-09 is Monday
        const result = await run(
          'datetime("2026-03-09T00:00:00Z") -> .weekday'
        );
        expect(result).toBe(1);
      }
    );

    rule('datetime.weekday.iso').it(
      'returns .weekday 7 for Sunday',
      async () => {
        // 2026-03-15 is Sunday
        const result = await run(
          'datetime("2026-03-15T00:00:00Z") -> .weekday'
        );
        expect(result).toBe(7);
      }
    );
  });

  // ============================================================
  // 3. now()
  // ============================================================

  describe('now()', () => {
    rule('now.instant').it(
      'returns deterministic value via nowMs [AC-7]',
      async () => {
        const result = await run('now() -> .unix', {
          nowMs: 1710316800000,
        });
        expect(result).toBe(1710316800000);
      }
    );

    it('second now() >= first now() (monotonic) [AC-B9]', async () => {
      const result = await run(
        'now() -> .unix => $first\nnow() -> .unix => $second\n$second >= $first',
        { nowMs: 1710316800000 }
      );
      expect(result).toBe(true);
    });

    it('halts when nowMs is NaN', async () => {
      await expectHaltMessage(
        () => run('now()', { nowMs: NaN }),
        'now() requires ctx.nowMs to be a finite integer'
      );
    });

    it('halts when nowMs is Infinity', async () => {
      await expectHaltMessage(
        () => run('now()', { nowMs: Infinity }),
        'now() requires ctx.nowMs to be a finite integer'
      );
    });

    it('halts when nowMs is a float', async () => {
      await expectHaltMessage(
        () => run('now()', { nowMs: 1710316800000.5 }),
        'now() requires ctx.nowMs to be a finite integer'
      );
    });
  });

  // ============================================================
  // 4. String methods: .iso(), .iso(offset)
  // ============================================================

  describe('string methods', () => {
    rule(
      'datetime.iso.format',
      'datetime.iso.suffix',
      'datetime-calendar.offset-default'
    ).it('.iso() returns UTC ISO string [AC-2]', async () => {
      const result = await run(`datetime("${REF_ISO}") -> .iso()`);
      expect(result).toBe('2026-03-13T08:00:00Z');
    });

    rule('datetime.iso.suffix', 'datetime-calendar.offset').it(
      '.iso(2) returns +02:00 string [AC-3]',
      async () => {
        const result = await run(`datetime("${REF_ISO}") -> .iso(2)`);
        expect(result).toBe('2026-03-13T10:00:00+02:00');
      }
    );

    rule('datetime.iso.suffix', 'datetime-calendar.offset').it(
      '.iso(5.5) returns +05:30 string [AC-4]',
      async () => {
        const result = await run(`datetime("${REF_ISO}") -> .iso(5.5)`);
        expect(result).toBe('2026-03-13T13:30:00+05:30');
      }
    );

    rule('datetime.date.format').it('.date() returns YYYY-MM-DD', async () => {
      const result = await run(`datetime("${REF_ISO}") -> .date()`);
      expect(result).toBe('2026-03-13');
    });

    rule('datetime.time.format').it('.time() returns HH:MM:SS', async () => {
      const result = await run(`datetime("${REF_ISO}") -> .time()`);
      expect(result).toBe('08:00:00');
    });
  });

  // ============================================================
  // 5. Local properties
  // ============================================================

  describe('local properties', () => {
    it('.local_iso contains +01:00 when timezone is 1 [AC-21]', async () => {
      const result = await run(`datetime("${REF_ISO}") -> .local_iso`, {
        timezone: 1,
      });
      expect(result).toContain('+01:00');
    });

    it('.local_iso contains Z when no timezone set [AC-22]', async () => {
      const result = (await run(
        `datetime("${REF_ISO}") -> .local_iso`
      )) as string;
      // Default timezone is 0, which produces "Z" suffix
      expect(result).toContain('Z');
    });

    rule('datetime.local_date.offset').it(
      '.local_date returns date at host timezone',
      async () => {
        // UTC 2026-03-13T23:00:00Z at timezone +2 is 2026-03-14
        const result = await run(
          'datetime("2026-03-13T23:00:00Z") -> .local_date',
          { timezone: 2 }
        );
        expect(result).toBe('2026-03-14');
      }
    );

    rule('datetime.local_offset.host').it(
      '.local_offset returns host timezone offset',
      async () => {
        const result = await run(`datetime("${REF_ISO}") -> .local_offset`, {
          timezone: 5.5,
        });
        expect(result).toBe(5.5);
      }
    );

    it('.local_iso halts when timezone is NaN', async () => {
      await expectHaltMessage(
        () => run(`datetime("${REF_ISO}") -> .local_iso`, { timezone: NaN }),
        'Invalid timezone offset'
      );
    });

    it('.local_date halts when timezone is Infinity', async () => {
      await expectHaltMessage(
        () =>
          run(`datetime("${REF_ISO}") -> .local_date`, {
            timezone: Infinity,
          }),
        'Invalid timezone offset'
      );
    });

    it('.local_time halts when timezone is -Infinity', async () => {
      await expectHaltMessage(
        () =>
          run(`datetime("${REF_ISO}") -> .local_time`, {
            timezone: -Infinity,
          }),
        'Invalid timezone offset'
      );
    });

    it('.local_offset halts when timezone is NaN', async () => {
      await expectHaltMessage(
        () => run(`datetime("${REF_ISO}") -> .local_offset`, { timezone: NaN }),
        'Invalid timezone offset'
      );
    });
  });

  // ============================================================
  // 6. Arithmetic
  // ============================================================

  describe('arithmetic', () => {
    rule('datetime.add.months').it(
      '.add(duration) clamps Jan 31 to Feb 28 [AC-15]',
      async () => {
        const result = await run(
          'datetime("2026-01-31T00:00:00Z") -> .add(duration(...dict[months: 1])) -> .iso()'
        );
        expect(result).toBe('2026-02-28T00:00:00Z');
      }
    );

    rule('datetime.add.ms').it(
      'pipe chain .add() -> .iso() works [AC-16]',
      async () => {
        const result = await run(
          `datetime("${REF_ISO}") -> .add(duration(...dict[hours: 2])) -> .iso()`
        );
        expect(result).toBe('2026-03-13T10:00:00Z');
      }
    );

    rule('datetime.diff.absolute').it(
      '.diff() returns absolute duration in ms',
      async () => {
        const result = await run(
          `datetime("${REF_ISO}") -> .diff(datetime(...dict[unix: 0])) => $dur\n$dur -> .total_ms`
        );
        expect(result).toBe(REF_UNIX);
      }
    );

    rule('datetime.diff.absolute').it(
      '.diff() is absolute regardless of order',
      async () => {
        const result = await run(
          `datetime(...dict[unix: 0]) -> .diff(datetime("${REF_ISO}")) => $dur\n$dur -> .total_ms`
        );
        expect(result).toBe(REF_UNIX);
      }
    );

    it('.add() across the 0-99 year boundary stays in range without NaN', async () => {
      const result = await run(
        'datetime(...dict[year: 95, month: 6, day: 1]) -> .add(duration(...dict[years: 10])) -> .year'
      );
      expect(result).toBe(105);
    });
  });

  // ============================================================
  // 7. Comparison
  // ============================================================

  describe('comparison', () => {
    rule('datetime.equality').it(
      'same instant from different forms -> == true [AC-17]',
      async () => {
        const result = await run(
          'datetime("2026-03-13T00:00:00Z") == datetime(...dict[year: 2026, month: 3, day: 13])'
        );
        expect(result).toBe(true);
      }
    );

    rule('datetime.equality').it('different instants -> == false', async () => {
      const result = await run(
        `datetime("${REF_ISO}") == datetime(...dict[unix: 0])`
      );
      expect(result).toBe(false);
    });

    it('.eq and .ne compare datetimes by instant', async () => {
      const same = `datetime("${REF_ISO}")`;
      expect(await run(`${same} -> .eq(datetime("${REF_ISO}"))`)).toBe(true);
      expect(await run(`${same} -> .ne(datetime(...dict[unix: 0]))`)).toBe(
        true
      );
    });

    it('.eq against a non-datetime halts with TYPE_MISMATCH', async () => {
      await expectHalt(() => run(`datetime("${REF_ISO}") -> .eq(42)`), {
        code: 'TYPE_MISMATCH',
      });
    });

    it('cross-type comparison halts with TYPE_MISMATCH', async () => {
      await expectHalt(() => run(`datetime("${REF_ISO}") == 42`), {
        code: 'TYPE_MISMATCH',
      });
    });

    it('cross-type comparison with string halts with TYPE_MISMATCH', async () => {
      await expectHalt(() => run(`datetime("${REF_ISO}") == "${REF_ISO}"`), {
        code: 'TYPE_MISMATCH',
      });
    });
  });

  // ============================================================
  // 8. JSON
  // ============================================================

  describe('json', () => {
    it('json() returns ISO string with milliseconds [AC-12]', async () => {
      const result = await run(`datetime("${REF_ISO}") -> json()`);
      expect(result).toBe('"2026-03-13T08:00:00.000Z"');
    });

    it('json() round-trip reconstructs same datetime [AC-B4]', async () => {
      // json() produces '"2026-03-13T08:00:00.000Z"' (with JSON quotes).
      // .replace_all strips quotes to get the raw ISO string.
      // datetime() reconstructs from the ISO string, producing the same unix.
      const result = await run(
        `datetime("${REF_ISO}") -> json() -> .replace_all("\\"", "") => $iso\n` +
          'datetime($iso) -> .unix'
      );
      expect(result).toBe(REF_UNIX);
    });
  });

  // ============================================================
  // 9. String interpolation
  // ============================================================

  describe('string interpolation', () => {
    rule('datetime.print').it(
      'interpolated datetime contains ISO UTC string [AC-19]',
      async () => {
        const result = (await run(
          `datetime("${REF_ISO}") => $dt\n"Created at {$dt}"`
        )) as string;
        // formatValue for datetime uses toISOString()
        expect(result).toContain('2026-03-13T08:00:00.000Z');
        expect(result).toBe('Created at 2026-03-13T08:00:00.000Z');
      }
    );
  });

  // ============================================================
  // 10. Zero
  // ============================================================

  describe('zero', () => {
    rule('datetime.zero.epoch').it(
      '.zero returns datetime(unix: 0)',
      async () => {
        const result = await run(`datetime("${REF_ISO}") -> .zero -> .unix`);
        expect(result).toBe(0);
      }
    );

    it('.zero -> .iso() returns epoch ISO', async () => {
      const result = await run(`datetime("${REF_ISO}") -> .zero -> .iso()`);
      expect(result).toBe('1970-01-01T00:00:00Z');
    });

    it('halts on .empty: datetime has no .empty method', async () => {
      await expect(run(`datetime("${REF_ISO}") -> .empty`)).rejects.toThrow(
        "Method 'empty' not supported on datetime"
      );
    });
  });

  // ============================================================
  // 11. Host interop
  // ============================================================

  describe('host interop', () => {
    rule('datetime.value').it(
      'toNativeValue() produces {unix, iso} shape [AC-B7]',
      async () => {
        const result = await run(`datetime("${REF_ISO}")`);
        const native = toNative(result);
        expect(native.rillTypeName).toBe('datetime');
        expect(native.value).toEqual({
          unix: REF_UNIX,
          iso: '2026-03-13T08:00:00.000Z',
        });
      }
    );
  });

  // ============================================================
  // 12. Error cases
  // ============================================================

  describe('error cases', () => {
    rule('datetime.no-argument').it(
      'datetime() with no args halts [AC-E1]',
      async () => {
        await expectHaltMessage(
          () => run('datetime()'),
          'datetime() requires arguments'
        );
      }
    );

    rule('datetime.out-of-range').it(
      'datetime(month: 13) halts [AC-E2]',
      async () => {
        await expectHaltMessage(
          () => run('datetime(...dict[year: 2026, month: 13, day: 1])'),
          'Invalid datetime component month: 13'
        );
      }
    );

    rule('value-size.datetime', 'halt.world-failure').it(
      'lets guard catch a unix count past the datetime range',
      async () => {
        const src = 'datetime(...dict[unix: 100000000000000000000])';
        await expectHalt(() => run(src), { code: 'INVALID_INPUT' });
        expect(await run(`guard { ${src} } => $r\n"{$r.!code}"`)).toBe(
          '#INVALID_INPUT'
        );
        expect(
          await run('datetime(...dict[unix: 8640000000000000]) -> .year')
        ).toBe(275760);
      }
    );

    rule('datetime.invalid').it(
      'datetime("now") halts for non-ISO string [AC-E3]',
      async () => {
        await expectHaltMessage(
          () => run('datetime("now")'),
          'Invalid ISO 8601 string: now'
        );
      }
    );

    it('.add(42) halts RILL-R003 for non-duration [AC-E5]', async () => {
      await expect(run(`datetime("${REF_ISO}") -> .add(42)`)).rejects.toThrow(
        'datetime.add() requires a duration argument'
      );
    });

    it('.diff("str") halts RILL-R003 for non-datetime [AC-E6]', async () => {
      await expect(
        run(`datetime("${REF_ISO}") -> .diff("str")`)
      ).rejects.toThrow('datetime.diff() requires a datetime argument');
    });

    it('datetime(unix: NaN) halts', async () => {
      const getNaN: RillFunction = {
        params: [],
        returnType: structureToTypeValue({ kind: 'number' }),
        fn: () => NaN,
      };
      await expectHaltMessage(
        () =>
          run('datetime(...dict[unix: getNaN()])', {
            functions: { getNaN },
          }),
        "Host function 'getNaN' returned a non-finite number at <root>: NaN"
      );
    });

    it('datetime(unix: Infinity) halts', async () => {
      const getInf: RillFunction = {
        params: [],
        returnType: structureToTypeValue({ kind: 'number' }),
        fn: () => Infinity,
      };
      await expectHaltMessage(
        () =>
          run('datetime(...dict[unix: getInf()])', {
            functions: { getInf },
          }),
        "Host function 'getInf' returned a non-finite number at <root>: Infinity"
      );
    });

    rule('datetime.out-of-range').it(
      'an impossible calendar date via string form halts #INVALID_INPUT',
      async () => {
        await expectHalt(() => run('datetime("2024-02-30T00:00:00Z")'), {
          code: 'INVALID_INPUT',
        });
      }
    );

    rule('datetime.out-of-range').it(
      'an hour of 24 in string form halts #INVALID_INPUT instead of rolling to the next day',
      async () => {
        await expectHalt(() => run('datetime("2024-01-01T24:00:00")'), {
          code: 'INVALID_INPUT',
        });
      }
    );

    it('a string-form hour of 24 halts with the same component detail as the named-component form', async () => {
      await expectHaltMessage(
        () => run('datetime("2024-01-01T24:00:00")'),
        'Invalid datetime component hour: 24'
      );
      await expectHaltMessage(
        () => run('datetime(...dict[year: 2024, month: 1, day: 1, hour: 24])'),
        'Invalid datetime component hour: 24'
      );
    });

    it('an hour of 23:59:59 in string form is accepted at the day boundary', async () => {
      const result = await run('datetime("2024-01-01T23:59:59Z") -> .hour');
      expect(result).toBe(23);
    });

    it('a date-only string is unaffected by time-of-day validation', async () => {
      const result = await run('datetime("2024-01-01") -> .day');
      expect(result).toBe(1);
    });

    rule('duration.fractional-months').it(
      'duration(months: 1.5) halts at construction',
      async () => {
        await expectHaltMessage(
          () => run('duration(...dict[months: 1.5])'),
          'duration months must be an integer'
        );
      }
    );

    it('error messages match spec patterns [EC-1, EC-3]', async () => {
      // EC-1: no args error message
      await expectHaltMessage(() => run('datetime()'), /requires arguments/);

      // EC-3: non-ISO string error message
      await expectHaltMessage(
        () => run('datetime("hello")'),
        /Invalid ISO 8601 string/
      );
    });
  });

  // ============================================================
  // 13. Collection errors
  // ============================================================

  describe('collection errors', () => {
    it('each on datetime halts with collection error [AC-E11, EC-6]', async () => {
      await expect(run(`datetime("${REF_ISO}") -> seq({ $ })`)).rejects.toThrow(
        'Collection operators require list, tuple, string, dict, ordered, map, iterator, or stream, got datetime'
      );
    });

    it('map on datetime halts with collection error [EC-6]', async () => {
      await expect(run(`datetime("${REF_ISO}") -> fan({ $ })`)).rejects.toThrow(
        /Collection operators require/
      );
    });

    it('filter on datetime halts with collection error [EC-6]', async () => {
      await expect(
        run(`datetime("${REF_ISO}") -> filter({ true })`)
      ).rejects.toThrow(/Collection operators require/);
    });
  });
  // ============================================================
  // 14. Reference rules
  // ============================================================

  describe('reference rules', () => {
    rule('datetime.from-offset').it(
      'converts a string with an offset to UTC',
      async () => {
        const result = await run(
          'datetime("2026-03-13T02:00:00+02:00") -> "{$}"'
        );
        expect(result).toBe('2026-03-13T00:00:00.000Z');
      }
    );

    rule('datetime.from-date').it(
      'reads a date-only string as midnight UTC',
      async () => {
        const result = await run('datetime("2026-03-13") -> "{$}"');
        expect(result).toBe('2026-03-13T00:00:00.000Z');
      }
    );

    rule('datetime.optional-fields', 'datetime.print').it(
      'accepts every time component after year, month, and day',
      async () => {
        const result = await run(
          'datetime(...dict[year: 2026, month: 3, day: 13, hour: 1, minute: 2, second: 3, ms: 4]) -> "{$}"'
        );
        expect(result).toBe('2026-03-13T01:02:03.004Z');
      }
    );

    rule('datetime.missing-field').it(
      'halts INVALID_INPUT when a required component is missing',
      async () => {
        await expectHalt(() => run('datetime(...dict[year: 2026, month: 3])'), {
          code: 'INVALID_INPUT',
        });
        await expectHalt(() => run('datetime(...dict[month: 3, day: 1])'), {
          code: 'INVALID_INPUT',
        });
      }
    );

    rule('datetime.wrong-type').it(
      'halts TYPE_MISMATCH when the first argument is not a string',
      async () => {
        await expectHalt(() => run('datetime(5)'), { code: 'TYPE_MISMATCH' });
        await expectHalt(() => run('datetime(true)'), {
          code: 'TYPE_MISMATCH',
        });
      }
    );

    rule('datetime.unknown-key').it(
      'halts RILL-R001 on a spread key that names no parameter',
      async () => {
        await expectHalt(
          () => run('datetime(...dict[year: 2026, month: 3, day: 1, foo: 1])'),
          { code: 'RILL_R001', hostErrorId: 'RILL-R001' }
        );
      }
    );

    rule('datetime.component-type').it(
      'halts TYPE_MISMATCH when a component is not a number',
      async () => {
        await expectHalt(
          () => run('datetime(...dict[year: "2026", month: 3, day: 1])'),
          { code: 'TYPE_MISMATCH' }
        );
        await expectHalt(() => run('datetime(...dict[unix: "0"])'), {
          code: 'TYPE_MISMATCH',
        });
      }
    );

    rule('datetime.one-form').it(
      'halts INVALID_INPUT when a call mixes input forms',
      async () => {
        await expectHalt(() => run('datetime("2026-03-13", "x")'), {
          code: 'INVALID_INPUT',
        });
        await expectHalt(
          () =>
            run(
              'datetime("2026-03-13", ...dict[year: 2026, month: 1, day: 1])'
            ),
          { code: 'INVALID_INPUT' }
        );
        await expectHalt(() => run('datetime(...dict[unix: 0, year: 2026])'), {
          code: 'INVALID_INPUT',
        });
      }
    );

    rule('datetime.ordering').it('orders datetimes by instant', async () => {
      expect(await run('datetime("2026-03-13") < datetime("2026-03-14")')).toBe(
        true
      );
      expect(
        await run('datetime("2026-03-13") >= datetime("2026-03-14")')
      ).toBe(false);
    });

    rule('datetime.no-arithmetic').it(
      'halts RILL-R002 on arithmetic or ordering against a non-datetime',
      async () => {
        await expectHalt(() => run('datetime("2026-03-13") + 1'), {
          code: 'RILL_R002',
          hostErrorId: 'RILL-R002',
        });
        await expectHalt(
          () => run('datetime("2026-03-13") - datetime("2026-03-12")'),
          { code: 'RILL_R002', hostErrorId: 'RILL-R002' }
        );
        await expectHalt(() => run('datetime("2026-03-13") < 1'), {
          code: 'RILL_R002',
          hostErrorId: 'RILL-R002',
        });
      }
    );
  });
});
