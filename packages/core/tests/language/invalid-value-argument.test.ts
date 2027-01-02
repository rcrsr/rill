/* oxlint-disable vitest/no-standalone-expect -- tests are registered through rule(...).it, which the plugin does not recognise */
/**
 * Rill Language Tests: invalid values as arguments, options and components
 *
 * An invalid value that reaches an argument, an operator option, an iterator
 * step or a temporal component raises the halt it holds, so guard catches it.
 */

import {
  anyTypeValue,
  createRuntimeContext,
  execute,
  parse,
  type RillValue,
  type RuntimeContext,
} from '@rcrsr/rill';
import { describe, expect } from 'vitest';
import { expectHalt } from '../helpers/halt.js';
import {
  caughtCode,
  INVALID_SOURCES,
  runWithInvalid,
} from '../helpers/invalid-host.js';
import { rule } from '../helpers/rule.js';

/** Runs a script against a host dict with a valid date and an invalid hour. */
async function runWithInvalidHour(script: string): Promise<RillValue> {
  const ctx: RuntimeContext = createRuntimeContext({
    functions: {
      invalid_hour: {
        returnType: anyTypeValue,
        params: [],
        fn: () => ({
          year: 2024,
          month: 1,
          day: 1,
          hour: ctx.invalidate(new Error('inner'), {
            code: 'CONFLICT',
            provider: 'test',
          }),
        }),
      },
    },
  });
  const { result } = await execute(parse(script), ctx);
  return result;
}

const BAD_ITERATOR = 'dict[done: false, value: 1, next: fn { bad() }]';

describe('An invalid value passed to an operation', () => {
  rule('invalid-value.access').it.each(
    INVALID_SOURCES.flatMap((s) =>
      [
        'datetime(...$b)',
        'log(...$b)',
        'fn(x: number = 1) { $x } => $f\n$f(...$b)',
      ].map((use) => ({ ...s, use }))
    )
  )(
    'lets guard catch the held halt for $use from $source',
    async ({ setup, use, code }) => {
      const lines = use.split('\n');
      const call = lines.pop() ?? '';
      const prelude = lines.map((line) => `${line}\n`).join('');
      expect(await caughtCode(`${setup}${prelude}`, call)).toBe(`#${code}`);
    }
  );

  rule('invalid-value.access').it.each([
    'list[1] -> fan({ $ }, held_field("concurrency"))',
    'list[1] -> filter({ $ == 1 }, held_field("concurrency"))',
    'list[1] -> batch(1, held_field("drop_partial"))',
    'list[1] -> batch(1, held_field("idle_flush"))',
    '1 -> chain(held_list())',
    'duration(...held_field("days"))',
    'datetime(...held_field("unix"))',
    `${BAD_ITERATOR} -> fan({ $ })`,
    `${BAD_ITERATOR} -> fold(0, { $@ + $ })`,
  ])('lets guard catch the held halt for %s', async (use) => {
    expect(await caughtCode('', use)).toBe('#CONFLICT');
  });

  rule('invalid-value.access').it(
    'lets guard catch the held halt for a spread argument that fails its type',
    async () => {
      expect(
        await caughtCode(
          'fn(x: number) { $x } => $f\n',
          '$f(...held_field("x"))'
        )
      ).toBe('#CONFLICT');
    }
  );

  rule('invalid-value.access').it(
    'lets guard catch the held halt for an invalid datetime component',
    async () => {
      const script =
        'guard { datetime(...invalid_hour()) } => $r\n"{$r.!code}"';
      expect(await runWithInvalidHour(script)).toBe('#CONFLICT');
    }
  );

  rule('invalid-value.hold').it(
    'holds an invalid value bound to an untyped parameter',
    async () => {
      expect(
        await runWithInvalid('fn(x) { $x.! } => $f\n$f(...held_field("x"))')
      ).toBe(true);
    }
  );

  rule('invalid-value.access').it.each([
    {
      use: 'datetime(...dict[month: 1])',
      setup: '',
      code: 'INVALID_INPUT',
    },
    {
      use: '$f(...list[1])',
      setup: 'fn(x: number) { $x } => $f\n',
      code: 'RILL_R001',
    },
  ])('keeps $use fatal', async ({ use, setup, code }) => {
    await expectHalt(() => runWithInvalid(`${setup}guard { ${use} }`), {
      code,
    });
  });
});
