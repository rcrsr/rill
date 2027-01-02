/* oxlint-disable vitest/no-standalone-expect -- tests are registered through rule(...).it, which the plugin does not recognise */
/**
 * Rill Language Tests: halts
 *
 * A halt stops evaluation. Recovery catches a catchable halt and turns it
 * into an invalid value; non-catchable halts, parse errors, and control
 * signals pass through recovery unchanged.
 */

import { describe, expect, it } from 'vitest';
import {
  anyTypeValue,
  callable,
  createConfigFilterResolver,
  createRillStream,
  createRuntimeContext,
  createVector,
  execute,
  parse,
  resolvePolicy,
  toCallable,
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
    name: 'an error message interpolating a value with no string form',
    source: 'fn { 1 } => $f\nerror "{$f}"',
    code: 'RILL_R036',
  },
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

/** A host stream over `chunks` that declares no chunk type. */
function hostStream(chunks: readonly unknown[]): RillValue {
  return createRillStream({
    chunks: (async function* () {
      yield* chunks as RillValue[];
    })(),
    resolve: async () => 1,
  });
}

/** Context whose host streams and iterators yield `held`. */
function yielding(held: unknown) {
  const finished = (): RillValue => ({ done: true, next: callable(finished) });
  const step = (value: unknown): RillValue => ({
    value: value as RillValue,
    done: false,
    next: callable(finished),
  });
  return createRuntimeContext({
    functions: {
      chunks: hostFn(() => hostStream([held])),
      first_step: hostFn(() => step(held)),
      next_step: hostFn(() => ({
        value: 1,
        done: false,
        next: callable(() => step(held)),
      })),
    },
  });
}

describe('a null or undefined value from a host stream or iterator', () => {
  const READS = [
    'chunks() -> seq({ $ })',
    'chunks() -> fan({ $ })',
    'chunks() -> fold(0, { $@ })',
    'chunks() -> take(1)',
    'chunks() -> skip(1)',
    'chunks() -> batch(1)',
    'chunks() -> sample(duration("1ms"))',
    'chunks() => $s\n$s()',
    'chunks() => $s\n$s.next().value',
    'first_step() -> seq({ $ })',
    'next_step() -> seq({ $ })',
    'next_step() -> take(2)',
  ];

  rule('value.host-null', 'halt.host-contract').it.each(
    [null, undefined].flatMap((held) => READS.map((read) => ({ held, read })))
  )('lets $held read by $read escape guard', async ({ held, read }) => {
    const [setup, use] = read.includes('\n') ? read.split('\n') : ['', read];
    await expect(
      execute(
        parse(`${setup}\nguard { ${use} } => $r\n$r.!code`),
        yielding(held)
      )
    ).rejects.toMatchObject({ errorId: 'RILL-R085' });
  });

  rule('halt.host-contract').it.each(READS)(
    'lets a plain JavaScript function read by %s escape guard',
    async (read) => {
      const [setup, use] = read.includes('\n') ? read.split('\n') : ['', read];
      await expect(
        execute(
          parse(`${setup}\nguard { ${use} } => $r\n$r.!code`),
          yielding(() => 1)
        )
      ).rejects.toMatchObject({ errorId: 'RILL-R085' });
    }
  );

  rule('value.host-null').it.each([0, false, ''])(
    'reads the falsy value %j as a value',
    async (held) => {
      for (const read of [
        'first_step() -> seq({ $ })',
        'chunks() -> take(1)',
      ]) {
        const { result } = await execute(parse(read), yielding(held));
        expect(result).toEqual([held]);
      }
    }
  );

  rule('value.host-null').it('reads a finished iterator', async () => {
    expect(await run('range(0, 0) -> seq({ $ })')).toEqual([]);
  });

  rule('value.host-null', 'halt.host-contract').it.each([
    ['null', null],
    ['undefined', undefined],
    ['a nested null', { a: null }],
  ])('lets %s as a stream resolution value escape guard', async (_, held) => {
    const unresolved = hostFn(() =>
      createRillStream({
        chunks: (async function* () {
          yield 1;
        })(),
        resolve: async () => held as unknown as RillValue,
      })
    );
    await expect(
      execute(
        parse('made() => $s\nguard { $s() } => $r\n$r.!code'),
        createRuntimeContext({ functions: { made: unresolved } })
      )
    ).rejects.toMatchObject({ errorId: 'RILL-R085' });
  });
});

describe('chunk kinds of a stream that declares no chunk type', () => {
  rule('iteration.chunk-type').it.each([
    'mixed() -> seq({ $ })',
    'mixed() -> batch(2)',
    'mixed() -> take(2)',
  ])('lets guard catch the mismatch from %s', async (use) => {
    const { result } = await execute(
      parse(`guard { ${use} } => $r\n"{$r.!code}"`),
      createRuntimeContext({
        functions: { mixed: hostFn(() => hostStream([1, 'a'])) },
      })
    );
    expect(result).toBe('#TYPE_MISMATCH');
  });

  rule('iteration.chunk-type').it.each([
    'mixed() -> skip(1)',
    'mixed() -> skip(2)',
  ])('keeps the kind of the skipped chunks in %s', async (use) => {
    const { result } = await execute(
      parse(`guard { ${use} } => $r\n"{$r.!code}"`),
      createRuntimeContext({
        functions: { mixed: hostFn(() => hostStream([1, 'a', 'b'])) },
      })
    );
    expect(result).toBe('#TYPE_MISMATCH');
  });
});

describe('halts a host policy raises', () => {
  const VALUE_PARAM = {
    name: 'value',
    type: { kind: 'any' },
    defaultValue: undefined,
    annotations: {},
  } as const;

  /**
   * Runs a guarded `$kb.search()` under `policy`. `redact` is the script the
   * `filter.redact` transform runs in the same context.
   */
  async function caughtUnderPolicy(
    policy: Parameters<typeof resolvePolicy>[0],
    redact: string
  ): Promise<RillValue> {
    const extensions: Record<string, RillValue> = {
      kb: {
        search: toCallable({
          params: [],
          returnType: anyTypeValue,
          fn: () => 'found',
        }),
      },
      filter: {
        redact: toCallable({
          params: [VALUE_PARAM],
          returnType: anyTypeValue,
          fn: async () => (await execute(parse(redact), ctx)).result,
        }),
      },
    };
    const ctx = createRuntimeContext({
      resolvers: {
        ext: (name: string) => ({
          kind: 'value',
          value: extensions[name] ?? '',
        }),
      },
      filterResolver: createConfigFilterResolver(
        resolvePolicy(policy, new Map(Object.entries(extensions)))
      ),
    });
    const source =
      'use<ext:kb> => $kb\nguard { $kb.search() } => $r\n"{$r.!code}"';
    return (await execute(parse(source), ctx)).result;
  }

  rule('invocation.policy-deny').it(
    'lets guard catch a denied call',
    async () => {
      const result = await caughtUnderPolicy(
        { kb: { search: { access: 'deny' } } },
        '""'
      );
      expect(result).toBe('#RILL_R088');
    }
  );

  rule('invocation.policy-cycle').it(
    'lets guard catch a transform that reaches itself',
    async () => {
      const result = await caughtUnderPolicy(
        { kb: { search: { access: 'allow', out: ['filter.redact'] } } },
        'use<ext:kb> => $inner\n$inner.search()'
      );
      expect(result).toBe('#RILL_R089');
    }
  );
});

describe('a host value a stream or iterator step holds at depth', () => {
  class Custom {}
  const HELD = [
    { name: 'a list holding null', held: () => [null] },
    { name: 'a dict holding null', held: () => ({ a: null }) },
    { name: 'a nested undefined', held: () => ({ a: [{ b: undefined }] }) },
    { name: 'a Date', held: () => new Date(0) },
    { name: 'a Set', held: () => new Set() },
    { name: 'a class instance', held: () => new Custom() },
    { name: 'a symbol', held: () => Symbol('s') },
    { name: 'a bigint', held: () => 1n },
  ];
  const READS = [
    'first_step().value',
    'next_step().next().value',
    'first_step() -> seq({ $ })',
    'chunks() -> seq({ $ })',
    'chunks() => $s\n$s.next().value',
  ];

  rule('value.host-null', 'halt.host-contract').it.each(
    HELD.flatMap(({ name, held }) =>
      READS.map((read) => ({ name, held, read }))
    )
  )('lets $name read by $read escape guard', async ({ held, read }) => {
    const [setup, use] = read.includes('\n') ? read.split('\n') : ['', read];
    await expect(
      execute(
        parse(`${setup}\nguard { ${use} } => $r\n$r.!code`),
        yielding(held())
      )
    ).rejects.toMatchObject({ errorId: 'RILL-R085' });
  });

  it('converts a JavaScript Map a step holds to a rill map', async () => {
    const { result } = await execute(
      parse('first_step().value.^type.signature'),
      yielding(new Map([['a', 1]]))
    );
    expect(result).toBe('map(string, number)');
  });
});

describe('a resolver that returns an iterator', () => {
  const finished = (): RillValue => ({ done: true, next: callable(finished) });
  const step = (value: unknown, next: () => RillValue): RillValue => ({
    value: value as RillValue,
    done: false,
    next: callable(next),
  });
  const resolvingTo = (value: RillValue) =>
    createRuntimeContext({
      resolvers: { ext: () => ({ kind: 'value', value }) },
    });

  rule('use.resolver-failure', 'value.host-null').it(
    'lets guard catch a null head as a resolver failure',
    async () => {
      const { result } = await execute(
        parse('guard { use<ext:i> } => $r\n"{$r.!code}"'),
        resolvingTo(step(null, finished))
      );
      expect(result).toBe('#RILL_R056');
    }
  );

  rule('value.host-null').it(
    'lets a later null step escape guard',
    async () => {
      await expect(
        execute(
          parse('guard { use<ext:i> -> seq({ $ }) } => $r\n$r.!code'),
          resolvingTo(step(1, () => step(null, finished)))
        )
      ).rejects.toMatchObject({ errorId: 'RILL-R085' });
    }
  );
});

describe('host step objects of unusual shape', () => {
  const finished = (): RillValue => ({ done: true, next: callable(finished) });
  const returning = (step: () => unknown) =>
    createRuntimeContext({
      functions: { held: hostFn(() => step() as RillValue) },
    });

  it.each([
    [
      'a frozen step',
      () =>
        Object.freeze({
          done: false,
          value: new Map([['a', 1]]),
          next: callable(finished),
        }),
    ],
    [
      'a step whose done is a prototype getter',
      () =>
        Object.assign(
          Object.create({
            get done() {
              return false;
            },
          }) as object,
          { value: new Map([['a', 1]]), next: callable(finished) }
        ),
    ],
  ])('converts the Map held by %s', async (_name, step) => {
    const { result } = await execute(
      parse('held() -> seq({ $.^type.signature })'),
      returning(step)
    );
    expect(result).toEqual(['map(string, number)']);
  });

  rule('value.host-null').it.each([
    [
      'a non-enumerable value',
      () =>
        Object.defineProperty(
          { done: false, next: callable(finished) },
          'value',
          { value: null }
        ),
    ],
    [
      'an inherited value',
      () =>
        Object.assign(Object.create({ value: null }) as object, {
          done: false,
          next: callable(finished),
        }),
    ],
  ])('lets %s holding null escape guard', async (_name, step) => {
    await expect(
      execute(parse('guard { held().value } => $r\n$r.!code'), returning(step))
    ).rejects.toMatchObject({ errorId: 'RILL-R085' });
  });

  rule('value.host-null').it(
    'checks a host copy of a step the runtime built',
    async () => {
      let built: Record<string, RillValue> = {};
      const ctx = createRuntimeContext({
        functions: {
          keep: {
            params: [
              {
                name: 'v',
                type: undefined,
                defaultValue: undefined,
                annotations: {},
              },
            ],
            returnType: anyTypeValue,
            fn: (args: Record<string, RillValue>) => {
              built = args['v'] as Record<string, RillValue>;
              return '';
            },
          },
          copy: hostFn(
            () => ({ ...built, value: null }) as unknown as RillValue
          ),
        },
      });
      await execute(parse('keep(range(0, 3))'), ctx);
      await expect(
        execute(parse('guard { copy().value } => $r\n$r.!code'), ctx)
      ).rejects.toMatchObject({ errorId: 'RILL-R085' });
    }
  );
});
