/**
 * A host result that nests an invalid value inside a collection, and what
 * reading, comparing, checking, or passing that collection does with it.
 */

import {
  anyTypeValue,
  callable,
  createRuntimeContext,
  execute,
  parse,
  type RillValue,
  type RuntimeContext,
} from '@rcrsr/rill';
import { describe, expect, it } from 'vitest';
import { expectHalt } from '../helpers/halt.js';
import { caughtCode, runWithInvalid } from '../helpers/invalid-host.js';

const INVALID_META = { code: 'CONFLICT', provider: 'test' } as const;

describe('selecting from a collection holding an invalid value', () => {
  it.each([
    ['', 'held_list() -> dict[a: 1]'],
    ['', 'held_list() -> list[1] ?? 2'],
    ['held_dict() => $d\n', 'list["a", "b"] -> $d'],
    ['held_dict() => $d\n', 'list["a", "b"] -> $d ?? 2'],
    ['held_dict() => $d\n', '$d.a.b ?? 2'],
    ['held_dict() => $d\n', '$d.a()'],
    ['held_dict() => $d\n', '1 -> $d.a()'],
  ])('raises the held code after "%s" from %s', async (setup, use) => {
    expect(await caughtCode(setup, use)).toBe('#CONFLICT');
  });

  it('captures the collection without a halt', async () => {
    expect(await runWithInvalid('held_dict() => $d\n"ok"')).toBe('ok');
  });
});

describe('comparing a collection holding an invalid value', () => {
  it.each([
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

  it.each([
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

  it('finds a valid element beside an invalid one', async () => {
    expect(await runWithInvalid('held_list2() -> .has(1)')).toBe(true);
  });
});

describe('checking a collection holding an invalid value against a type', () => {
  it.each([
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

  it.each([
    'bad() => $x:dict\n$x',
    'held_dict() -> :dict(a: dict) => $d\n$d.a',
    'held_list() -> list(any) => $l\n$l[0]',
    'fn():stream() { bad() -> yield } => $gen\n$gen() -> seq({ $ }) => $l\n$l[0]',
  ])('holds the invalid value through %s', async (script) => {
    expect(await runWithInvalid(`${script} => $held\n"{$held.!code}"`)).toBe(
      '#CONFLICT'
    );
  });

  it('keeps the type mismatch fatal for held_list() -> :number', async () => {
    await expectHalt(() => runWithInvalid('guard { held_list() -> :number }'), {
      code: 'TYPE_MISMATCH',
    });
  });
});

describe('picking an invalid value by destructure', () => {
  it.each([
    'held_list() -> destruct<destruct<$x>>',
    'held_list() -> destruct<$x:string>',
    'held_dict() -> destruct<a: $x:string>',
  ])('lets guard catch the held halt for %s', async (use) => {
    expect(await caughtCode('', use)).toBe('#CONFLICT');
  });

  it.each([
    'held_list() -> destruct<$x>',
    'held_dict() -> destruct<a: $x>',
    'held_list() -> destruct<$x:any>',
    'held_dict() -> destruct<a: $x:dict>',
  ])('holds the invalid value bound by %s', async (use) => {
    expect(await runWithInvalid(`${use}\n"{$x.!code}"`)).toBe('#CONFLICT');
  });
});

describe('passing a collection holding an invalid value to an operation', () => {
  it.each([
    'list[1] -> fan({ $ }, held_field("concurrency"))',
    'list[1] -> filter({ $ == 1 }, held_field("concurrency"))',
    'list[1] -> batch(1, held_field("drop_partial"))',
    'list[1] -> batch(1, held_field("idle_flush"))',
    '1 -> chain(held_list())',
    'duration(...held_field("days"))',
    'datetime(...held_field("unix"))',
  ])('lets guard catch the held halt for %s', async (use) => {
    expect(await caughtCode('', use)).toBe('#CONFLICT');
  });

  it('lets guard catch a spread argument that fails its type', async () => {
    expect(
      await caughtCode('fn(x: number) { $x } => $f\n', '$f(...held_field("x"))')
    ).toBe('#CONFLICT');
  });

  it('holds an invalid value bound to an untyped parameter', async () => {
    expect(
      await runWithInvalid('fn(x) { $x.! } => $f\n$f(...held_field("x"))')
    ).toBe(true);
  });

  it('lets guard catch the held halt for an invalid datetime component', async () => {
    const ctx: RuntimeContext = createRuntimeContext({
      functions: {
        invalid_hour: {
          returnType: anyTypeValue,
          params: [],
          fn: () => ({
            year: 2024,
            month: 1,
            day: 1,
            hour: ctx.invalidate(new Error('inner'), INVALID_META),
          }),
        },
      },
    });
    const { result } = await execute(
      parse('guard { datetime(...invalid_hour()) } => $r\n"{$r.!code}"'),
      ctx
    );
    expect(result).toBe('#CONFLICT');
  });

  it('keeps an invalid value a host step holds inside a list', async () => {
    const ctx: RuntimeContext = createRuntimeContext({
      functions: {
        held: {
          returnType: anyTypeValue,
          params: [],
          fn: (): RillValue => ({
            value: [ctx.invalidate(new Error('inner'), INVALID_META)],
            done: false,
            next: callable(() => ({ done: true })),
          }),
        },
      },
    });
    const { result } = await execute(
      parse('held().value -> .len => $n\n$n'),
      ctx
    );
    expect(result).toBe(1);
  });
});
