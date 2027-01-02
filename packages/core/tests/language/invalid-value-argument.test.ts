/* oxlint-disable vitest/no-standalone-expect -- tests are registered through rule(...).it, which the plugin does not recognise */
/**
 * Rill Language Tests: invalid values as arguments, options and components
 *
 * An invalid value that reaches an argument, an operator option, an iterator
 * step raises the halt it holds, so guard catches it.
 */

import { describe, expect, it } from 'vitest';
import { expectHalt } from '../helpers/halt.js';
import {
  caughtCode,
  INVALID_SOURCES,
  runWithInvalid,
} from '../helpers/invalid-host.js';
import { rule } from '../helpers/rule.js';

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
    `${BAD_ITERATOR} -> fan({ $ })`,
    `${BAD_ITERATOR} -> fold(0, { $@ + $ })`,
  ])('lets guard catch the held halt for %s', async (use) => {
    expect(await caughtCode('', use)).toBe('#CONFLICT');
  });

  it.each([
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
