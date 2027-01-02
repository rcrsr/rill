/* oxlint-disable vitest/no-standalone-expect -- tests are registered through rule(...).it, which the plugin does not recognise */
/**
 * Rill Language Tests: An invalid value where a bool or a key is read
 *
 * A condition, a logical operand, a predicate result, and a sort key that are
 * invalid raise the halt they hold, which `guard` catches. A short-circuited
 * operand is never read.
 */

import { describe, expect } from 'vitest';
import {
  caughtCode,
  INVALID_SOURCES,
  runWithInvalid,
} from '../helpers/invalid-host.js';
import { rule } from '../helpers/rule.js';

/** Call result that is invalid for the element 1. */
const HELD = '($ == 1) ? $b ! false';

describe.each(INVALID_SOURCES)(
  'An invalid bool from $source',
  ({ setup, code }) => {
    rule('invalid-value.access').it.each([
      '!$b',
      '$b && true',
      'true && $b',
      '$b || true',
      'false || $b',
      '$b ? 1 ! 2',
      '$b -> ? 1 ! 2',
      'assert $b',
      '1 -> while ($b) do { 1 }',
      '0 -> while (($ == 0) ? true ! $b) do { $ + 1 }',
      'do { 1 } while ($b)',
    ])('raises the held code from %s', async (use) => {
      expect(await caughtCode(setup, use)).toBe(`#${code}`);
    });

    rule('invalid-value.access').it.each(['true || $b', 'false && $b'])(
      'never reads the skipped operand of %s',
      async (use) => {
        expect(await runWithInvalid(`${setup}${use}`)).toBe(
          use.startsWith('true')
        );
      }
    );

    rule('filter.invalid').it('raises the held code from filter', async () => {
      const use = `list[1, 2] -> filter({ ${HELD} })`;
      expect(await caughtCode(setup, use)).toBe(`#${code}`);
    });

    rule('slicing.predicate-invalid').it.each(['start_when', 'stop_when'])(
      'raises the held code from %s',
      async (name) => {
        const use = `list[1, 2] -> ${name}({ ${HELD} })`;
        expect(await caughtCode(setup, use)).toBe(`#${code}`);
      }
    );

    rule('sort.invalid-key').it.each(['list[1, 2]', 'dict[a: 1, b: 2]'])(
      'raises the held code from sort over %s',
      async (source) => {
        const use = `${source} -> sort(fn(x) { $b })`;
        expect(await caughtCode(setup, use)).toBe(`#${code}`);
      }
    );
  }
);
