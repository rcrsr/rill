/* oxlint-disable vitest/no-standalone-expect -- tests are registered through rule(...).it, which the plugin does not recognise */
/**
 * Rill Language Tests: Calling through an invalid value
 *
 * A method call, function call, annotation access, or use<> identifier that
 * reaches an invalid value halts with the code the value holds, which guard
 * catches. A miss that `??` recovers, and the status probes, do not halt.
 */

import { describe, expect } from 'vitest';
import { expectHalt } from '../helpers/halt.js';
import {
  caughtCode,
  INVALID_SOURCES,
  runWithInvalid,
} from '../helpers/invalid-host.js';
import { rule } from '../helpers/rule.js';

describe.each(INVALID_SOURCES)(
  'Calling through an invalid value from $source',
  ({ setup, code }) => {
    rule('invalid-value.access').it.each([
      '$b.eq(1)',
      '$b.ne(1)',
      '$b.lt(1)',
      '$b.upper()',
      '$b.nope()',
      '$b()',
      '$b(1)',
      '1 -> $b()',
      'use<$b>',
      'use<($b)>',
    ])('raises the held halt from %s', async (use) => {
      expect(await caughtCode(setup, use)).toBe(`#${code}`);
    });
  }
);

describe('Calling through an invalid value from a host result', () => {
  rule('invalid-value.access').it.each([
    'bad().a',
    'bad().upper',
    'bad().^name',
    'bad()()',
    '"{bad().a}"',
  ])('raises the held halt from %s', async (use) => {
    expect(await caughtCode('', use)).toBe('#CONFLICT');
  });

  rule('invalid-value.hold').it.each(['$d.a()', '1 -> $d.a()'])(
    'raises the held halt of a dict entry from %s',
    async (use) => {
      expect(await caughtCode('held_dict() => $d\n', use)).toBe('#CONFLICT');
    }
  );
});

describe('Recovery and probes on an invalid value', () => {
  rule('invalid-value.access').it.each([
    'bad().a ?? 1',
    'bad().nope() ?? 1',
    'bad() => $b\n$b.nope() ?? 1',
  ])('recovers the miss in %s', async (script) => {
    expect(await runWithInvalid(script)).toBe(1);
  });

  rule('invalid-value.hold').it.each([
    ['bad() => $b\n$b.!', true],
    ['bad() => $b\n"{$b.!code}"', '#CONFLICT'],
    ['"{bad().^type}"', 'dict'],
  ])('resolves %j', async (script, expected) => {
    expect(await runWithInvalid(script)).toStrictEqual(expected);
  });

  rule('invalid-value.access').it(
    'halts past guard for a missing method on a valid dict',
    async () => {
      await expectHalt(
        () => runWithInvalid('guard { dict[a: 1].nope() } => $r\n1'),
        { code: 'RILL_R009' }
      );
    }
  );

  rule('invalid-value.access').it(
    'halts past guard for an undefined argument variable',
    async () => {
      await expectHalt(
        () => runWithInvalid('bad() => $b\nguard { $b.eq($missing) } => $r\n1'),
        { code: 'RILL_R005' }
      );
    }
  );
});
