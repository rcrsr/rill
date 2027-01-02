/* oxlint-disable vitest/no-standalone-expect -- tests are registered through rule(...).it, which the plugin does not recognise */
/**
 * Rill Language Tests: comparing collections that hold an invalid value
 *
 * A comparison or membership check whose only type mismatch comes from a
 * nested invalid value raises the held halt, so guard catches it. A mismatch
 * the invalid value did not cause stays a fatal type error.
 */

import { describe, expect } from 'vitest';
import { expectHalt } from '../helpers/halt.js';
import { caughtCode, runWithInvalid } from '../helpers/invalid-host.js';
import { rule } from '../helpers/rule.js';

describe('Comparing a collection that holds an invalid value', () => {
  rule('invalid-value.access').it.each([
    'held_list() == list[1]',
    'held_dict() != dict[a: 1]',
    'list[1] == held_list()',
    'held_dict().eq(dict[a: 1])',
    'held_list() -> .ne(list[1])',
    'held_list() -> .has(1)',
    'held_list() -> .has_any(list[1])',
    'list[1] -> .has_all(held_list())',
  ])('lets guard catch the held halt for %s', async (use) => {
    expect(await caughtCode('', use)).toBe('#CONFLICT');
  });

  rule('invalid-value.access').it.each([
    'held_list() == 5',
    'tuple[1] == tuple["a"]',
    'held_list2() == list["a"]',
    'held_list2() != list["a"]',
    'held_list2() -> .has("a")',
    'held_list2() -> .has_any(list["a"])',
    'list["a"] -> .has_any(held_list2())',
    'list["a"] -> .has_all(held_list2())',
    'list["a"] -> .has_any(held_list2_reversed())',
    'list[dict[a: "x"]] -> .has_any(held_dicts())',
  ])('keeps the type mismatch fatal for %s', async (use) => {
    await expectHalt(() => runWithInvalid(`guard { ${use} }`), {
      code: 'TYPE_MISMATCH',
    });
  });

  rule('invalid-value.hold').it(
    'finds a valid element beside an invalid one',
    async () => {
      expect(await runWithInvalid('held_list2() -> .has(1)')).toBe(true);
    }
  );
});
