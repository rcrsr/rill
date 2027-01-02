/* oxlint-disable vitest/no-standalone-expect -- tests are registered through rule(...).it, which the plugin does not recognise */
/**
 * Rill Language Tests: Selecting with or from an invalid value
 *
 * Selection, dispatch and type-locked capture that reach an invalid value
 * halt with the code that value holds, so `guard` catches the halt. Reads
 * that recover or keep the value are unaffected.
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

    rule('invalid-value.access').it.each(['$b.?a', '$b.?["a"]', '$b.?'])(
      'answers false to the probe %s',
      async (probe) => {
        const result = await runWithInvalid(`${setup}${probe}`);
        expect(result).toBe(false);
      }
    );

    rule('invalid-value.access').it.each(['$b.a ?? 1', '$b[0] ?? 1'])(
      'recovers %s with the default',
      async (read) => {
        const result = await runWithInvalid(`${setup}${read}`);
        expect(result).toBe(1);
      }
    );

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

describe('Selection from host values holding an invalid value', () => {
  rule('invalid-value.access').it.each([
    ['', 'bad()[0]'],
    ['', 'bad()["a"]'],
    ['', 'held_list() -> dict[a: 1]'],
    ['', 'held_list() -> list[1] ?? 2'],
    ['held_dict() => $d\n', 'list["a", "b"] -> $d'],
  ])('raises the held code after "%s" from %s', async (setup, use) => {
    const result = await caughtCode(setup, use);
    expect(result).toBe('#CONFLICT');
  });

  rule('invalid-value.access').it(
    'recovers a string key read on an invalid result',
    async () => {
      const result = await runWithInvalid('bad()["a"] ?? 1');
      expect(result).toBe(1);
    }
  );

  rule('invalid-value.hold').it(
    'captures a collection holding an invalid value',
    async () => {
      const result = await runWithInvalid('held_dict() => $d\n"ok"');
      expect(result).toBe('ok');
    }
  );

  rule('invalid-value.access').it(
    'recovers a path through an invalid element with the dispatch default',
    async () => {
      const result = await runWithInvalid(
        'held_dict() => $d\nlist["a", "b"] -> $d ?? 2'
      );
      expect(result).toBe(2);
    }
  );

  it.each([
    ['dict[a: 1][1]', 'TYPE_MISMATCH'],
    ['list[1]["x"]', 'RILL_R002'],
  ])('escapes guard for the wrong key type in %s', async (use, code) => {
    await expectHalt(() => runWithInvalid(`guard { ${use} }`), { code });
  });
});
