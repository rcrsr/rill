/* oxlint-disable vitest/no-standalone-expect -- tests are registered through rule(...).it, which the plugin does not recognise */
/**
 * Rill Language Tests: halts
 *
 * A halt stops evaluation. Recovery catches a catchable halt and turns it
 * into an invalid value; non-catchable halts, parse errors, and control
 * signals pass through recovery unchanged.
 */

import { describe, expect } from 'vitest';
import {
  anyTypeValue,
  createRillStream,
  createRuntimeContext,
  createVector,
  execute,
  parse,
  type ResolverResult,
  type RillFunctionDefinition,
  type RillValue,
  type TimeoutScheduler,
} from '@rcrsr/rill';
import { run } from '../helpers/runtime.js';
import { expectHalt } from '../helpers/halt.js';
import { rule } from '../helpers/rule.js';

/** A host function that records every value it receives. */
function recorder(received: RillValue[]) {
  return {
    see: {
      params: [
        {
          name: 'v',
          type: undefined,
          defaultValue: undefined,
          annotations: {},
        },
      ],
      returnType: anyTypeValue,
      fn: (args: Record<string, RillValue>): RillValue => {
        received.push(args['v'] ?? null);
        return '';
      },
    },
  };
}

type RunOptions = NonNullable<Parameters<typeof run>[1]>;

/**
 * A halting script. `code` is the halt's atom name, or the error id
 * (`RILL-...`) for an error raised without one.
 */
interface HaltRow {
  readonly name: string;
  readonly source: string;
  readonly code: string;
  readonly options?: (() => RunOptions) | undefined;
}

/** A host contract violation, which surfaces as a host error with an id. */
interface HostContractRow {
  readonly name: string;
  readonly source: string;
  readonly errorId: string;
  readonly fn: RillFunctionDefinition['fn'];
}

/** Asserts that the halt raised by the row passes through an enclosing guard. */
async function expectEscapes(row: HaltRow): Promise<void> {
  const exec = () => run(`guard {\n${row.source}\n}`, row.options?.());
  if (row.code.startsWith('RILL-')) {
    await expect(exec()).rejects.toMatchObject({ errorId: row.code });
    return;
  }
  await expectHalt(exec, { code: row.code });
}

/** Asserts that an enclosing guard turns the row's halt into an invalid value. */
async function expectCaught(row: HaltRow): Promise<void> {
  const source = `guard {\n${row.source}\n} => $r\nlist[$r.!, "{$r.!code}"]`;
  expect(await run(source, row.options?.())).toEqual([true, `#${row.code}`]);
}

function hostFn(fn: RillFunctionDefinition['fn']): RillFunctionDefinition {
  return { params: [], returnType: anyTypeValue, fn };
}

function bigList(): RunOptions {
  return {
    variables: { big: Array.from({ length: 15000 }, (_, i) => i + 1) },
  };
}

function resolving(resolve: () => ResolverResult): () => RunOptions {
  return () => ({ resolvers: { host: resolve } });
}

/** A value holding `count` dicts, used to pass the extension member cap. */
function dictOfDicts(count: number): RillValue {
  const value: Record<string, RillValue> = {};
  for (let i = 0; i < count; i++) value[`k${i}`] = {};
  return value;
}

// Timers fire fast; the host call stays pending until one has fired.
function expiringTimeout(): RunOptions {
  let markExpired: () => void = () => {};
  const expired = new Promise<void>((resolve) => {
    markExpired = resolve;
  });
  const scheduler: TimeoutScheduler = {
    setTimeout: (fn) =>
      setTimeout(() => {
        fn();
        markExpired();
      }, 5),
    clearTimeout: (handle) => clearTimeout(handle),
  };
  return {
    scheduler,
    functions: {
      wait: hostFn(async () => {
        await expired;
        return '';
      }),
    },
  };
}

/** Squares ten eight times over, giving 1e256 without an exponent literal. */
const BIG_NUMBER =
  'fn(x) { $x * $x } => $sq\n10 -> $sq -> $sq -> $sq -> $sq -> $sq -> $sq -> $sq -> $sq => $big';

const PROBE_ROWS: readonly HaltRow[] = [
  { name: 'a type error', source: '1 == "1"', code: 'TYPE_MISMATCH' },
  { name: 'an undefined name', source: '$nope', code: 'RILL_R005' },
  { name: 'a missing method', source: 'list[1] -> .keys', code: 'RILL_R003' },
  {
    name: 'an excess argument',
    source: 'fn(x: number) { $x } => $f\n$f(1, 2)',
    code: 'RILL-R045',
  },
  {
    name: 'a spread of a non-dict',
    source: 'list[1] => $o\n^(...$o) fn(x) { $x }',
    code: 'RILL_R002',
  },
  {
    name: 'a broken type lock',
    source: '1 => $x\n"a" => $x',
    code: 'RILL_R001',
  },
  {
    name: 'a missing key',
    source: 'dict[a: 1] => $d\n$d.b',
    code: 'RILL_R009',
  },
  {
    name: 'a missing index',
    source: 'list[1] => $l\n$l[5]',
    code: 'RILL_R009',
  },
  {
    name: 'a malformed type form',
    source: '"abc" -> :tuple(a: number)',
    code: 'INVALID_INPUT',
  },
  { name: 'division by zero', source: '1 / 0', code: 'RILL_R002' },
  {
    name: 'a map with non-string keys converted to dict',
    source: 'map[#a: 1] -> dict',
    code: 'RILL_R036',
  },
];

const LIMIT_ROWS: readonly HaltRow[] = [
  {
    name: 'take',
    source: '$big -> take(20000)',
    code: 'RILL_R010',
    options: bigList,
  },
  {
    name: 'skip',
    source: 'iterate(0, { $ + 1 }) -> skip(15000)',
    code: 'RILL_R010',
  },
  {
    name: 'batch',
    source: '$big -> batch(1)',
    code: 'RILL_R010',
    options: bigList,
  },
  {
    name: 'window',
    source: '$big -> window(1)',
    code: 'RILL_R010',
    options: bigList,
  },
  {
    name: 'start_when',
    source: '$big -> start_when({ $ > 0 })',
    code: 'RILL_R010',
    options: bigList,
  },
  {
    name: 'stop_when',
    source: '$big -> stop_when({ $ < 0 })',
    code: 'RILL_R010',
    options: bigList,
  },
  {
    name: 'seq',
    source: 'range(0, 20000) -> seq({ $ })',
    code: 'RILL_R010',
  },
  {
    name: 'iterate',
    source: 'iterate(0, { $ + 1 }) -> seq({ $ })',
    code: 'RILL_R010',
  },
  {
    name: 'while',
    source: '0 -> while ($ < 20000) do { $ + 1 }',
    code: 'RILL_R010',
  },
  {
    name: 'call depth',
    source: 'fn(n) { $self($n + 1) } => $self\n$self(0)',
    code: 'RILL_R010',
  },
];

const HOST_CONTRACT_ROWS: readonly HostContractRow[] = [
  {
    name: 'a zero-dimension vector',
    source: 'host()',
    errorId: 'RILL-R074',
    fn: () => createVector(new Float32Array([]), 'm'),
  },
  {
    name: 'an invalidation with an invented code',
    source: 'host()',
    errorId: 'RILL-R084',
    fn: (_args, ctx) =>
      ctx.invalidate(new Error('rejected'), {
        code: 'PAYMENT_FAILED',
        provider: 'host',
      }),
  },
  {
    name: 'an undefined return value',
    source: 'host()',
    errorId: 'RILL-R085',
    fn: () => undefined as unknown as RillValue,
  },
];

const WORLD_ROWS: readonly HaltRow[] = [
  {
    name: 'a host invalid value',
    source: 'fetch() -> .upper',
    code: 'UNAVAILABLE',
    options: () => ({
      functions: {
        fetch: hostFn((_args, ctx) =>
          ctx.invalidate(new Error('down'), {
            code: 'UNAVAILABLE',
            provider: 'host',
          })
        ),
      },
    }),
  },
  { name: 'a missing resolver', source: 'use<nope:x>', code: 'RILL_R054' },
  {
    name: 'a failing resolver',
    source: 'use<host:x>',
    code: 'RILL_R056',
    options: resolving(() => {
      throw new Error('down');
    }),
  },
  {
    name: 'an extension past the member cap',
    source: 'use<host:big>',
    code: 'RILL_R090',
    options: resolving(() => ({ kind: 'value', value: dictOfDicts(10000) })),
  },
  {
    name: 'the host timeout',
    source: 'hang()',
    code: 'RILL_R012',
    options: () => ({
      timeout: 20,
      functions: { hang: hostFn(() => new Promise<RillValue>(() => {})) },
    }),
  },
  {
    name: 'a total time bound',
    source: 'timeout(total: duration("1d")) { wait() }',
    code: 'RILL_R082',
    options: expiringTimeout,
  },
  {
    name: 'an idle time bound',
    source: 'timeout(idle: duration("1d")) { wait() }',
    code: 'RILL_R083',
    options: expiringTimeout,
  },
  {
    name: 'arithmetic overflow',
    source: `${BIG_NUMBER}\n$big * $big`,
    code: 'INVALID_INPUT',
  },
  {
    name: 'a datetime past its range',
    source: 'datetime(...dict[year: 300000, month: 1, day: 1])',
    code: 'INVALID_INPUT',
  },
  {
    name: 'a string past its limit',
    source: '"ab" -> .repeat(1000000000)',
    code: 'INVALID_INPUT',
  },
  { name: 'an unparsable number', source: '"a" -> number', code: 'RILL_R038' },
  {
    name: 'an unparsable datetime',
    source: 'datetime("nope")',
    code: 'INVALID_INPUT',
  },
  {
    name: 'an unparsable duration',
    source: 'duration("nope")',
    code: 'INVALID_INPUT',
  },
  { name: 'an unparsable atom', source: '"1x" -> atom', code: 'INVALID_INPUT' },
  {
    name: 'a bad regex',
    source: '"a" -> .match("(")',
    code: 'INVALID_INPUT',
  },
  {
    name: 'a value JSON does not carry',
    source: 'fn { 1 } => $f\njson($f)',
    code: 'INVALID_INPUT',
  },
  {
    name: 'a join of a value with no string form',
    source: 'fn { 1 } => $f\nlist[$f] -> .join(",")',
    code: 'RILL_R036',
  },
  {
    name: 'an interpolation of a value with no string form',
    source: 'fn { 1 } => $f\n"{$f}"',
    code: 'RILL_R036',
  },
  {
    name: 'a mixed-type untyped stream',
    source: 'mixed() -> seq({ $ })',
    code: 'TYPE_MISMATCH',
    options: () => ({
      functions: {
        mixed: hostFn(() =>
          createRillStream({
            chunks: (async function* () {
              yield 1;
              yield 'a';
            })(),
            resolve: async () => '',
          })
        ),
      },
    }),
  },
];

describe('Rill Language: halts', () => {
  rule('halt.definition').it(
    'runs the statement after a guard that caught the halt',
    async () => {
      expect(await run('guard { "a" -> number } => $r\n"after"')).toBe('after');
    }
  );

  rule('halt.no-exceptions', 'halt.catchable').it(
    'turns a caught halt into an invalid value at the guard',
    async () => {
      expect(await run('guard { "a" -> number } => $r\n$r.!')).toBe(true);
    }
  );

  rule('halt.error-code').it(
    'exposes the error code of a caught halt as an atom',
    async () => {
      expect(
        await run('guard { "a" -> number } => $r\n$r.!code == #RILL_R038')
      ).toBe(true);
    }
  );

  describe('non-catchable halts escape guard', () => {
    rule('halt.catchable', 'halt.non-catchable').it.each([
      ['an error statement', 'guard { error "boom" }', 'RILL-R016'],
      ['a failed assert', 'guard { assert false "nope" }', 'RILL-R015'],
      [
        'a parameter type mismatch',
        'fn(x: number) { $x } => $f\nguard { $f("a") }',
        'RILL-R001',
      ],
      [
        'a missing argument',
        'fn(x: number) { $x } => $f\nguard { $f() }',
        'RILL-R044',
      ],
      [
        'an excess argument',
        'fn(x: number) { $x } => $f\nguard { $f(1, 2) }',
        'RILL-R045',
      ],
      [
        'the loop iteration limit',
        'guard { 0 -> while ($ < 20000) do { $ + 1 } }',
        'RILL-R010',
      ],
      [
        'the call depth limit',
        'fn(n) { $self($n + 1) } => $self\nguard { $self(0) }',
        'RILL-R010',
      ],
    ])('%s', async (_name, source, id) => {
      await expect(run(source)).rejects.toMatchObject({ errorId: id });
    });

    rule('halt.non-catchable').it(
      'lets a call made after the runtime is disposed escape guard',
      async () => {
        const received: RillValue[] = [];
        const ctx = createRuntimeContext({ functions: recorder(received) });
        await ctx.dispose();
        await expectHalt(
          () => execute(parse('guard { see(1) } => $r\n$r.!code'), ctx),
          { code: 'DISPOSED' }
        );
        expect(received).toEqual([]);
      }
    );
  });

  describe('host-initiated halts escape guard', () => {
    rule('halt.non-catchable').it(
      'lets the abort raised after the host aborts the run escape guard',
      async () => {
        const controller = new AbortController();
        const ctx = createRuntimeContext({
          signal: controller.signal,
          functions: {
            stop: hostFn(() => {
              controller.abort();
              return '';
            }),
          },
        });
        await expectHalt(
          () => execute(parse('guard {\n stop()\n 1\n }'), ctx),
          {
            code: 'DISPOSED',
          }
        );
      }
    );

    rule('halt.non-catchable').it(
      'lets a result matching an autoExceptions pattern escape guard',
      async () => {
        const ctx = createRuntimeContext({ autoExceptions: ['^ERR'] });
        await expectHalt(
          () => execute(parse('guard {\n "ERR x"\n 1\n }'), ctx),
          { code: 'R999' }
        );
      }
    );
  });

  describe('halts sorted by what could have ruled them out', () => {
    rule('halt.probe-rule').it.each(PROBE_ROWS)(
      'lets $name escape guard with $code',
      expectEscapes
    );

    rule('halt.limit-fatal').it.each(LIMIT_ROWS)(
      'lets the $name limit escape guard with #$code',
      expectEscapes
    );

    rule('halt.host-contract').it.each(HOST_CONTRACT_ROWS)(
      'lets $name escape guard with $errorId',
      async ({ source, errorId, fn }) => {
        await expect(
          run(`guard { ${source} }`, { functions: { host: hostFn(fn) } })
        ).rejects.toMatchObject({ errorId });
      }
    );

    rule('halt.world-failure').it.each(WORLD_ROWS)(
      'catches $name as #$code',
      expectCaught
    );
  });

  rule('halt.parse').it(
    'reports a parse error before any statement runs, even inside guard',
    async () => {
      const received: RillValue[] = [];
      await expect(
        run('see(1)\nguard { 1 + ) }', { functions: recorder(received) })
      ).rejects.toMatchObject({ errorId: 'RILL-P001' });
      expect(received).toEqual([]);
    }
  );

  describe('control signals pass through guard', () => {
    rule('halt.signals', 'break.not-halt').it(
      'lets break leave the loop',
      async () => {
        expect(
          await run('list[1, 2, 3] -> seq({ ($ == 2) ? guard { break } ! $ })')
        ).toEqual([1]);
      }
    );

    rule('halt.signals', 'break.not-halt').it(
      'lets return leave the function',
      async () => {
        expect(
          await run('fn(x) { guard { $x -> return }\n8 } => $g\n$g(7)')
        ).toBe(7);
      }
    );
  });
});
