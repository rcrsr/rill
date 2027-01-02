/**
 * Test helpers for host functions that yield invalid values.
 *
 * Every host function here holds the code `CONFLICT`: `bad()` returns an
 * invalid value; `held_list()`, `held_list2()`,
 * `held_list2_reversed()`, `held_dicts()`, `held_dict()`, and
 * `held_field(name)` return collections that nest one.
 */

import {
  anyTypeValue,
  createRuntimeContext,
  execute,
  parse,
  type RillValue,
  type RuntimeContext,
} from '@rcrsr/rill';

/** Script operands holding an invalid value in `$b`, with the held code. */
export const INVALID_SOURCES = [
  { source: 'a host function', setup: 'bad() => $b\n', code: 'CONFLICT' },
  {
    source: 'a caught conversion',
    setup: 'guard { "a" -> number } => $b\n',
    code: 'RILL_R038',
  },
] as const;

function createInvalidContext(): RuntimeContext {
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
  const ctx: RuntimeContext = createRuntimeContext({
    functions: {
      bad: host(bad),
      held_list: host(() => [bad()]),
      held_list2: host(() => [1, bad()]),
      held_list2_reversed: host(() => [bad(), 1]),
      held_dicts: host(() => [{ a: bad() }, { a: 1 }]),
      held_dict: host(() => ({ a: bad() })),
      held_field: {
        returnType: anyTypeValue,
        params: [
          {
            name: 'name',
            type: { kind: 'string' },
            defaultValue: undefined,
            annotations: {},
          },
        ],
        fn: (args: Record<string, RillValue>) =>
          Object.fromEntries([[String(args['name']), bad()]]),
      },
    },
  });
  return ctx;
}

/** Runs a script with the invalid-value host functions registered. */
export async function runWithInvalid(script: string): Promise<RillValue> {
  const { result } = await execute(parse(script), createInvalidContext());
  return result;
}

/**
 * Runs `use` under `guard` after `setup` and returns the caught code as
 * printed, such as `#CONFLICT`. A halt that escapes `guard` rejects.
 */
export function caughtCode(setup: string, use: string): Promise<RillValue> {
  return runWithInvalid(`${setup}guard { ${use} } => $r\n"{$r.!code}"`);
}
