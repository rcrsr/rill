/* oxlint-disable vitest/no-standalone-expect -- tests are registered through rule(...).it, which the plugin does not recognise */
/**
 * Rill Language Tests: Using an invalid value
 *
 * Interpolating an invalid value into a string, or placing one in a
 * collection literal, halts with the code the invalid value holds. Probing
 * the value with `.!` or `.!code` does not halt. Closures and iterators have
 * no string form, so interpolating either, at any depth, halts RILL-R036.
 */

import { describe, expect, it } from 'vitest';
import {
  anyTypeValue,
  callable,
  createRillStream,
  createRuntimeContext,
  execute,
  parse,
  parseWithRecovery,
  type RillValue,
  type RuntimeContext,
} from '@rcrsr/rill';
import { expectHalt } from '../helpers/halt.js';
import {
  caughtCode,
  INVALID_SOURCES,
  runWithInvalid,
} from '../helpers/invalid-host.js';
import { rule } from '../helpers/rule.js';
import { run } from '../helpers/runtime.js';

const HELD = 'guard(on: list[#NOT_A_CODE]) { 1 } => $x\n';

/** Runs a script through parseWithRecovery + execute and returns its value. */
async function runRecovered(src: string): Promise<unknown> {
  const parsed = parseWithRecovery(src);
  const { result } = await execute(parsed.ast, createRuntimeContext({}));
  return result;
}

describe('Invalid value in string interpolation', () => {
  rule('invalid-value.interpolate').it(
    'guard around an interpolation yields the held code of $x',
    async () => {
      const result = await runRecovered(
        `${HELD}guard { "{$x}" } => $r\n$r.!code == $x.!code`
      );
      expect(result).toBe(true);
    }
  );

  it('halts when an interpolation is captured', async () => {
    await expectHalt(() => runRecovered(`${HELD}"{$x}" => $s`), {
      code: 'R001',
    });
  });

  it('does not halt on "{$x.!}"', async () => {
    expect(await runRecovered(`${HELD}"{$x.!}"`)).toBe('true');
  });

  it('does not halt on "{$x.!code}"', async () => {
    expect(await runRecovered(`${HELD}"{$x.!code}"`)).toBe('#R001');
  });

  rule('conversion.no-string-form').it(
    'halts RILL-R036 when a closure is interpolated',
    async () => {
      await expectHalt(() => runRecovered('fn(a) { $a } => $fn\n"{$fn}"'), {
        code: 'RILL_R036',
        hostErrorId: 'RILL-R036',
        messagePattern: /cannot convert fn to string/,
      });
    }
  );

  rule('conversion.no-string-form').it(
    'halts RILL-R036 when an iterator is interpolated',
    async () => {
      await expectHalt(() => runRecovered('range(0, 3) => $it\n"{$it}"'), {
        code: 'RILL_R036',
        hostErrorId: 'RILL-R036',
        messagePattern: /cannot convert iterator to string/,
      });
    }
  );

  rule('conversion.no-string-nested').it.each([
    ['list', '"{list[$f]}"', /cannot convert list to string: contains fn/],
    ['dict', '"{dict[a: $f]}"', /cannot convert dict to string: contains fn/],
    [
      'tuple',
      '"{tuple[$it]}"',
      /cannot convert tuple to string: contains iterator/,
    ],
    [
      'ordered',
      '"{ordered[a: $f]}"',
      /cannot convert ordered to string: contains fn/,
    ],
  ])(
    'halts RILL-R036 when a %s holding a callable is interpolated',
    async (_name, interp, messagePattern) => {
      await expectHalt(
        () => runRecovered(`fn(a) { $a } => $f\nrange(0, 3) => $it\n${interp}`),
        { code: 'RILL_R036', hostErrorId: 'RILL-R036', messagePattern }
      );
    }
  );

  it('guard around a nested interpolation yields the R036 code', async () => {
    const result = await runRecovered(
      'fn(a) { $a } => $f\nguard { "{list[$f]}" } => $r\n$r.!code == #RILL_R036'
    );
    expect(result).toBe(true);
  });
});

describe('Invalid value in a collection literal', () => {
  rule('invalid-value.collection').it.each([
    ['list element', 'list[$x]'],
    ['tuple element', 'tuple[$x]'],
    ['dict value', 'dict[a: $x]'],
    ['ordered value', 'ordered[a: $x]'],
    ['multi-key dict value', 'dict[list["a", "b"]: $x]'],
  ])('halts with the held code for a %s', async (_name, literal) => {
    await expectHalt(() => runRecovered(`${HELD}${literal}`), {
      code: 'R001',
    });
  });

  // A literal holding an invalid value halts at construction, so a spread
  // source holding one must come from a host function.
  rule('invalid-value.origin').it.each([
    ['list spread', 'list[...held_list()]'],
    ['dict spread', 'dict[...held_dict()]'],
  ])('halts with the held code for a %s', async (_name, script) => {
    await expectHalt(() => runWithInvalid(script), { code: 'CONFLICT' });
  });

  it('does not halt on list[$x.!]', async () => {
    expect(await runRecovered(`${HELD}list[$x.!]`)).toEqual([true]);
  });
});

const CAUGHT = 'guard { "a" -> number } => $r\n';

describe('Status of an invalid value', () => {
  rule('invalid-value.origin', 'invalid-value.status').it(
    'a guard catch yields a value carrying the halt status',
    async () => {
      expect(
        await run(
          `${CAUGHT}list[$r.!, $r.!code == #RILL_R038, $r.!message, $r.!provider -> :?string, $r.!raw -> :?string, $r.!trace -> :?list]`
        )
      ).toEqual([
        true,
        true,
        'cannot convert string "a" to number',
        true,
        true,
        true,
      ]);
    }
  );

  rule('invalid-value.valid-status').it(
    'a valid value reports #ok and empty fields',
    async () => {
      expect(
        await run(
          '5 => $v\nlist[$v.!, $v.!code == #ok, $v.!message, $v.!provider, $v.!raw, $v.!trace]'
        )
      ).toEqual([false, true, '', '', '', []]);
    }
  );

  rule('invalid-value.probe').it.each([
    '$r.!',
    '$r.!code',
    '$r.!message',
    '$r.!provider',
    '$r.!raw',
    '$r.!trace',
  ])('%s does not halt on an invalid value', async (probe) => {
    await expect(run(`${CAUGHT}${probe}`)).resolves.toBeDefined();
  });
});

describe('Using and holding an invalid value', () => {
  rule('invalid-value.access').it.each([
    ['a field read', '$r.a'],
    ['an index read', '$r[0]'],
    ['a method call', '$r -> .upper'],
    ['an operator', '$r + 1'],
    ['a comparison', '$r == 1'],
    ['a pipe into a block', '$r -> { $ }'],
    ['a conversion', '$r -> string'],
  ])('%s raises the held halt', async (_name, use) => {
    await expectHalt(() => run(`${CAUGHT}${use}`), { code: 'RILL_R038' });
  });

  rule('invalid-value.hold').it(
    'a capture, a variable read, ?? and a probe do not raise the held halt',
    async () => {
      expect(await run(`${CAUGHT}$r => $s\nlist[$s.!, $r ?? 1]`)).toEqual([
        true,
        1,
      ]);
    }
  );
});

const OPERAND_FORMS = [
  ['a left ordering operand', '$b < 1'],
  ['a right ordering operand', '1 > $b'],
  ['a unary minus operand', '-$b'],
  ['a variable dict key', 'dict[$b: 1]'],
  ['a computed dict key', 'dict[($b): 1]'],
  ['a variable slice bound', 'list[1, 2] -> slice<$b:>'],
  ['a computed slice bound', 'list[1, 2] -> slice<($b):>'],
] as const;

describe.each(INVALID_SOURCES)(
  'Invalid value from $source as an operand',
  ({ setup, code }) => {
    rule('invalid-value.access').it.each(OPERAND_FORMS)(
      'raises the held halt for %s',
      async (_name, use) => {
        await expectHalt(() => runWithInvalid(`${setup}${use}`), { code });
      }
    );

    rule('invalid-value.access').it.each(OPERAND_FORMS)(
      'lets guard catch the held halt for %s',
      async (_name, use) => {
        expect(await caughtCode(setup, use)).toBe(`#${code}`);
      }
    );
  }
);

describe('Invalid host value used directly as an operand', () => {
  rule('invalid-value.access').it.each([
    ['a left ordering operand', 'bad() < 1'],
    ['a right ordering operand', '1 > bad()'],
    ['a unary minus operand', '-bad()'],
  ])('lets guard catch the held halt for %s', async (_name, use) => {
    expect(await caughtCode('', use)).toBe('#CONFLICT');
  });
});

describe('Invalid value picked by destructure', () => {
  rule('invalid-value.access').it.each([
    ['a nested pattern', 'held_list() -> destruct<destruct<$x>>'],
    ['a typed list capture', 'held_list() -> destruct<$x:string>'],
    ['a typed key capture', 'held_dict() -> destruct<a: $x:string>'],
  ])('lets guard catch the held halt for %s', async (_name, use) => {
    expect(await caughtCode('', use)).toBe('#CONFLICT');
  });

  rule('invalid-value.hold').it.each([
    ['a list capture', 'held_list() -> destruct<$x>'],
    ['a key capture', 'held_dict() -> destruct<a: $x>'],
    ['a list capture typed any', 'held_list() -> destruct<$x:any>'],
    ['a key capture typed dict', 'held_dict() -> destruct<a: $x:dict>'],
  ])('holds the invalid value bound by %s', async (_name, use) => {
    expect(await runWithInvalid(`${use}\n"{$x.!code}"`)).toBe('#CONFLICT');
  });
});

/**
 * Runs a script with a host stream (`chunks()`) and host iterators
 * (`first_step()`, `next_step()`) that invalidate what they yield.
 */
async function runWithInvalidSteps(script: string): Promise<RillValue> {
  const bad = (): RillValue =>
    ctx.invalidate(new Error('inner'), {
      code: 'CONFLICT',
      provider: 'test',
    });
  const host = (fn: () => RillValue) => ({
    returnType: anyTypeValue,
    params: [],
    fn,
  });
  const finished = (): RillValue => ({
    done: true,
    next: callable(finished),
  });
  const invalidStep = (): RillValue => ({
    value: bad(),
    done: false,
    next: callable(finished),
  });
  const ctx: RuntimeContext = createRuntimeContext({
    functions: {
      chunks: host(() =>
        createRillStream({
          chunks: (async function* () {
            yield bad();
          })(),
          resolve: async () => '',
        })
      ),
      first_step: host(invalidStep),
      next_step: host(() => ({
        value: 1,
        done: false,
        next: callable(invalidStep),
      })),
    },
  });
  const { result } = await execute(parse(script), ctx);
  return result;
}

describe('Invalid values a host stream or iterator yields', () => {
  rule('invalid-value.origin').it.each([
    ['a stream chunk', 'chunks() -> seq({ "{$.!code}" })', ['#CONFLICT']],
    [
      'an iterator value',
      'first_step() -> seq({ "{$.!code}" })',
      ['#CONFLICT'],
    ],
    [
      'a later iterator value',
      'next_step() -> seq({ "{$.!code}" })',
      ['#ok', '#CONFLICT'],
    ],
  ])('reads %s as the invalid value the host made', async (_n, use, codes) => {
    expect(await runWithInvalidSteps(use)).toEqual(codes);
  });
});

describe('Invalid values a resolver, a resolution, or recovery makes', () => {
  rule('invalid-value.origin').it(
    'reads the resolution value a host stream invalidated',
    async () => {
      const ctx: RuntimeContext = createRuntimeContext({
        functions: {
          source: {
            returnType: anyTypeValue,
            params: [],
            fn: () =>
              createRillStream({
                chunks: (async function* () {
                  yield 1;
                })(),
                resolve: async () =>
                  ctx.invalidate(new Error('inner'), {
                    code: 'CONFLICT',
                    provider: 'test',
                  }),
              }),
          },
        },
      });
      const { result } = await execute(
        parse('source() => $s\n"{$s().!code}"'),
        ctx
      );
      expect(result).toBe('#CONFLICT');
    }
  );

  rule('invalid-value.origin').it(
    'reads a resolver result the host invalidated',
    async () => {
      const ctx: RuntimeContext = createRuntimeContext({
        resolvers: {
          ext: () => ({
            kind: 'value',
            value: ctx.invalidate(new Error('inner'), {
              code: 'CONFLICT',
              provider: 'test',
            }),
          }),
        },
      });
      const { result } = await execute(
        parse('use<ext:x> => $x\n"{$x.!code}"'),
        ctx
      );
      expect(result).toBe('#CONFLICT');
    }
  );

  rule('invalid-value.origin').it(
    'reads a value parse recovery left invalid',
    async () => {
      expect(await runRecovered(`${HELD}$x.!code == #R001`)).toBe(true);
    }
  );
});
