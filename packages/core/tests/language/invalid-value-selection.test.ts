/* oxlint-disable vitest/no-standalone-expect -- tests are registered through rule(...).it, which the plugin does not recognise */
/**
 * Rill Language Tests: Selecting with or from an invalid value
 *
 * Selection, dispatch and type-locked capture that reach an invalid value
 * halt with the code that value holds, so `guard` catches the halt, with or
 * without a `??` default. Reads that keep the value are unaffected.
 */

import { describe, expect, it } from 'vitest';
import { expectHalt } from '../helpers/halt.js';
import {
  caughtCode,
  INVALID_SOURCES,
  runWithInvalid,
} from '../helpers/invalid-host.js';
import { rule } from '../helpers/rule.js';

const DICT = 'dict[a: 1] => $d\n';

describe.each(INVALID_SOURCES)(
  'Selection with an invalid value from $source',
  ({ setup, code }) => {
    rule('invalid-value.access').it.each([
      'dict[a: 1][$b]',
      'list[1][$b]',
      'tuple[1][$b]',
      'ordered[a: 1][$b]',
      'map["a": 1][$b]',
      '"abc"[$b]',
      '$d.$b',
      '$d.?$b',
      '$d.?[$b]',
      'list[1] -> [$b]',
      '1 -> $b',
      '"a" -> $b',
      'list["a"] -> $b',
      '$b.?[0]',
    ])('raises the held code from %s', async (use) => {
      const result = await caughtCode(setup + DICT, use);
      expect(result).toBe(`#${code}`);
    });

    rule('invalid-value.access').it.each(['1 => $x', 'list[1] => $x'])(
      'raises the held code capturing into a lock set by %s',
      async (lock) => {
        const result = await caughtCode(setup, `${lock}\n$b => $x`);
        expect(result).toBe(`#${code}`);
      }
    );

    rule('invalid-value.access').it.each([
      '$b.a ?? 1',
      '$b[0] ?? 1',
      '$b.a.b ?? 1',
      '$b.$k ?? 1',
    ])('raises the held code past the default from %s', async (read) => {
      const result = await caughtCode(`${setup}"a" => $k\n`, read);
      expect(result).toBe(`#${code}`);
    });

    rule('invalid-value.hold').it.each([
      'list[] -> $b',
      '$b => $x\n$b => $x\n$x',
    ])('keeps the invalid value through %s', async (use) => {
      const result = await runWithInvalid(
        `${setup}${use} => $kept\n"{$kept.!code}"`
      );
      expect(result).toBe(`#${code}`);
    });
  }
);

describe('Selection from an invalid host result', () => {
  rule('invalid-value.access').it.each(['bad()[0]', 'bad()["a"]'])(
    'raises the held code from %s',
    async (use) => {
      expect(await caughtCode('', use)).toBe('#CONFLICT');
    }
  );

  rule('invalid-value.access').it(
    'raises the held code past the default from bad()["a"] ?? 1',
    async () => {
      expect(await caughtCode('', 'bad()["a"] ?? 1')).toBe('#CONFLICT');
    }
  );

  it.each([
    ['dict[a: 1][1]', 'TYPE_MISMATCH'],
    ['list[1]["x"]', 'RILL_R002'],
  ])('escapes guard for the wrong key type in %s', async (use, code) => {
    await expectHalt(() => runWithInvalid(`guard { ${use} }`), { code });
  });
});
