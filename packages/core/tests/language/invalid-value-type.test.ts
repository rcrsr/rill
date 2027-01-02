/* oxlint-disable vitest/no-standalone-expect -- tests are registered through rule(...).it, which the plugin does not recognise */
/**
 * Rill Language Tests: checking an invalid value against a type
 *
 * A type assertion, type reference, stream yield, conversion, or option check
 * that meets an invalid value raises the held halt, so guard catches it. A
 * check the value passes holds it, and a mismatch the invalid value did not
 * cause stays a fatal type error.
 */

import { describe, expect, it } from 'vitest';
import { expectHalt } from '../helpers/halt.js';
import {
  INVALID_SOURCES,
  caughtCode,
  runWithInvalid,
} from '../helpers/invalid-host.js';
import { rule } from '../helpers/rule.js';

describe('Checking an invalid value against a type', () => {
  describe.each(INVALID_SOURCES)('with $b from $source', ({ setup, code }) => {
    rule('invalid-value.access').it.each([
      '$b:string',
      '$b => $x:number',
      '1:$b',
      '1:?$b',
      '1 => $x:$b',
      'list($b)',
      'union($b, string)',
      'fn(x: $b) { $x }',
      'fn():stream(number) { $b -> yield } => $gen\n$gen() -> seq({ $ })',
      'fn():stream(number):number { $b } => $gen\n$gen() => $s\n$s()',
      'fn():stream(number):number { $b -> return } => $gen\n$gen() => $s\n$s()',
    ])('lets guard catch the held halt for %s', async (use) => {
      expect(await caughtCode(setup, use)).toBe(`#${code}`);
    });
  });

  rule('invalid-value.access').it(
    'lets guard catch the held halt for bad() => $x:string',
    async () => {
      expect(await caughtCode('', 'bad() => $x:string')).toBe('#CONFLICT');
    }
  );

  rule('invalid-value.hold').it(
    'holds the invalid value through bad() => $x:any',
    async () => {
      expect(
        await runWithInvalid('bad() => $x:any\n$x => $held\n"{$held.!code}"')
      ).toBe('#CONFLICT');
    }
  );

  it('keeps the type mismatch fatal for "a" => $x:number', async () => {
    await expectHalt(() => runWithInvalid('guard { "a" => $x:number }'), {
      code: 'TYPE_MISMATCH',
    });
  });
});
