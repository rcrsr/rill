/* oxlint-disable vitest/no-standalone-expect -- tests are registered through rule(...).it, which the plugin does not recognise */
/**
 * Rill Language Tests: checking an invalid value against a type
 *
 * A type assertion, type reference, stream yield, conversion, or option check
 * that meets an invalid value raises the held halt, so guard catches it. A
 * check the value passes holds it, and a mismatch the invalid value did not
 * cause stays a fatal type error.
 */

import { describe, expect } from 'vitest';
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

  rule('invalid-value.access').it.each([
    'bad() => $x:string',
    'held_list() => $x:list(number)',
    'held_dict() -> :dict(a: number)',
    'held_dict() -> dict(a: number)',
    'held_dict() -> ordered(a: number)',
    'held_list() -> tuple(number)',
    'held_list() -> list(number)',
    'held_dict() -> dict(a: dict(b: number))',
    'guard(on: held_list()) { 1 }',
  ])('lets guard catch the held halt for %s', async (use) => {
    expect(await caughtCode('', use)).toBe('#CONFLICT');
  });

  rule('invalid-value.hold').it.each([
    'bad() => $x:any\n$x',
    'bad() => $x:dict\n$x',
    'held_dict() -> :dict(a: dict) => $d\n$d.a',
    'held_list() -> list(any) => $l\n$l[0]',
    'fn():stream() { bad() -> yield } => $gen\n$gen() -> seq({ $ }) => $l\n$l[0]',
  ])('holds the invalid value through %s', async (script) => {
    expect(await runWithInvalid(`${script} => $held\n"{$held.!code}"`)).toBe(
      '#CONFLICT'
    );
  });

  rule('invalid-value.access').it('probes $b:?number as false', async () => {
    expect(await runWithInvalid('bad() => $b\n$b:?number')).toBe(false);
  });

  rule('invalid-value.access').it.each([
    '"a" => $x:number',
    'held_list() -> :number',
  ])('keeps the type mismatch fatal for %s', async (use) => {
    await expectHalt(() => runWithInvalid(`guard { ${use} }`), {
      code: 'TYPE_MISMATCH',
    });
  });
});
