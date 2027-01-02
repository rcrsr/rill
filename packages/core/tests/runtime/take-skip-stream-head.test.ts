/**
 * take() / skip() head-step counting on host streams and stream closures.
 *
 * A stream from createRillStream begins with a value-less "pending" head step
 * (done:false, no `value`); the first .next pulls the first chunk. walkIteratorSteps
 * must not count that head step as a produced element, or take() returns one chunk
 * short and skip() keeps one too many. Iterators (range/cycle) carry a value in their
 * head step and must stay correct.
 */

import {
  anyTypeValue,
  callable,
  createRillStream,
  createRuntimeContext,
  type RillFunction,
  type RillStream,
  type RillValue,
} from '@rcrsr/rill';
import { describe, expect, it } from 'vitest';

import { run, runWithContext } from '../helpers/runtime.js';
import { expectHalt } from '../helpers/halt.js';

/** Host function returning a fresh RillStream over the given chunks. */
function makeStreamFn(chunks: RillValue[]): RillFunction {
  return {
    params: [],
    returnType: anyTypeValue,
    fn: (): RillStream =>
      createRillStream({
        chunks: (async function* () {
          for (const v of chunks) yield v;
        })(),
        resolve: () => Promise.resolve(null),
      }),
  };
}

const streamOf12345 = { functions: { s: makeStreamFn([1, 2, 3, 4, 5]) } };
const mixedTypeStream = { functions: { s: makeStreamFn([1, 'a', 2]) } };

/**
 * Host function returning a custom iterator whose head carries one value and
 * whose every later step carries no `value` key
 * (`{done: false, next: ...}`, looping forever). walkIteratorSteps counts raw
 * steps taken as well as produced elements, so this must halt with
 * #RILL_R010 instead of spinning forever.
 */
function makeValuelessIterFn(): RillFunction {
  const step = (): RillValue => ({ done: false, next: callable(step) });
  const head = (): RillValue => ({
    done: false,
    value: 0,
    next: callable(step),
  });
  return {
    params: [],
    returnType: anyTypeValue,
    fn: head,
  };
}

const valuelessIter = { functions: { valueless_iter: makeValuelessIterFn() } };

describe('take/skip head-step counting on host streams (#274)', () => {
  it('take(2) yields the first two chunks', async () => {
    expect(await run('s() -> take(2)', streamOf12345)).toEqual([1, 2]);
  });

  it('take(1) yields the first chunk', async () => {
    expect(await run('s() -> take(1)', streamOf12345)).toEqual([1]);
  });

  it('skip(2) drops the first two chunks', async () => {
    expect(await run('s() -> skip(2)', streamOf12345)).toEqual([3, 4, 5]);
  });

  it('skip(5) drops all chunks, yielding []', async () => {
    expect(await run('s() -> skip(5)', streamOf12345)).toEqual([]);
  });

  it('take(5) yields every chunk', async () => {
    expect(await run('s() -> take(5)', streamOf12345)).toEqual([1, 2, 3, 4, 5]);
  });

  it('take(9) beyond length yields every chunk', async () => {
    expect(await run('s() -> take(9)', streamOf12345)).toEqual([1, 2, 3, 4, 5]);
  });

  it('skip(0) yields every chunk', async () => {
    expect(await run('s() -> skip(0)', streamOf12345)).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('take/skip on stream closures (#274)', () => {
  it('take(2) on a :stream(number) fn yields the first two chunks', async () => {
    const result = await run(
      `
        fn():stream(number) {
          1 -> yield
          2 -> yield
          3 -> yield
        } => $gen
        $gen() -> take(2)
      `
    );
    expect(result).toEqual([1, 2]);
  });

  it('skip(1) on a :stream(number) fn drops the first chunk', async () => {
    const result = await run(
      `
        fn():stream(number) {
          1 -> yield
          2 -> yield
          3 -> yield
        } => $gen
        $gen() -> skip(1)
      `
    );
    expect(result).toEqual([2, 3]);
  });
});

describe('take/skip on iterators stay correct (#274 regression guard)', () => {
  it('range(0,5) -> take(2) yields [0,1]', async () => {
    expect(await run('range(0, 5) -> take(2)')).toEqual([0, 1]);
  });

  it('range(0,5) -> skip(2) yields [2,3,4]', async () => {
    expect(await run('range(0, 5) -> skip(2)')).toEqual([2, 3, 4]);
  });

  it('list[1,2] -> cycle -> take(4) yields [1,2,1,2]', async () => {
    expect(await run('list[1, 2] -> cycle -> take(4)')).toEqual([1, 2, 1, 2]);
  });
});

describe('take/skip on a value-less custom iterator halts fatally at MAX_ITER', () => {
  it('does not let guard recover the take(5) raw-step overrun', async () => {
    await expectHalt(
      () => run('guard { valueless_iter() -> take(5) }', valuelessIter),
      {
        code: 'RILL_R010',
        hostErrorId: 'RILL-R010',
        messagePattern: /exceeded.*step limit/,
      }
    );
  });

  it('does not let guard recover the skip(5) raw-step overrun', async () => {
    await expectHalt(
      () => run('guard { valueless_iter() -> skip(5) }', valuelessIter),
      {
        code: 'RILL_R010',
        hostErrorId: 'RILL-R010',
        messagePattern: /exceeded.*step limit/,
      }
    );
  });

  it('take(5) on a value-less iterator halts (not swallowed) when unguarded', async () => {
    await expectHalt(() => run('valueless_iter() -> take(5)', valuelessIter), {
      code: 'RILL_R010',
      hostErrorId: 'RILL-R010',
      messagePattern: /exceeded.*step limit/,
    });
  });
});

/** Host function returning an iterator whose `.next` yields `bad` instead of a step dict. */
function makeBadNextIterFn(bad: RillValue): RillFunction {
  return {
    params: [],
    returnType: anyTypeValue,
    fn: (): RillValue => ({
      done: false,
      value: 1,
      next: callable(() => bad),
    }),
  };
}

describe('take/skip reject malformed .next results', () => {
  it('halts RILL-R002 when .next returns a list', async () => {
    await expectHalt(
      () =>
        run('bad_iter() -> take(3)', {
          functions: { bad_iter: makeBadNextIterFn([1, 2]) },
        }),
      {
        code: 'RILL_R002',
        hostErrorId: 'RILL-R002',
        messagePattern: /Iterator\/stream \.next must be a function/,
      }
    );
  });

  it('halts RILL-R002 when .next returns a number', async () => {
    await expectHalt(
      () =>
        run('bad_iter() -> take(3)', {
          functions: { bad_iter: makeBadNextIterFn(5) },
        }),
      {
        code: 'RILL_R002',
        hostErrorId: 'RILL-R002',
        messagePattern: /Iterator\/stream \.next must return an object/,
      }
    );
  });
});

describe('take/skip enforce stream chunk-type homogeneity (#342)', () => {
  it('take over a mixed number/string stream halts #TYPE_MISMATCH', async () => {
    const result = await run(
      `
        guard {
          s() -> take(3)
        } => $r
        $r.! ? ($r.!code == #TYPE_MISMATCH) ! false
      `,
      mixedTypeStream
    );
    expect(result).toBe(true);
  });

  it('skip over a mixed number/string stream halts #TYPE_MISMATCH', async () => {
    const result = await run(
      `
        guard {
          s() -> skip(1)
        } => $r
        $r.! ? ($r.!code == #TYPE_MISMATCH) ! false
      `,
      mixedTypeStream
    );
    expect(result).toBe(true);
  });

  it('take over a homogeneous stream returns the expected head', async () => {
    expect(await run('s() -> take(2)', streamOf12345)).toEqual([1, 2]);
  });

  it('skip over a homogeneous stream returns the expected tail', async () => {
    expect(await run('s() -> skip(2)', streamOf12345)).toEqual([3, 4, 5]);
  });

  it('seq over the same mixed stream halts with the same #TYPE_MISMATCH', async () => {
    const result = await run(
      `
        guard {
          s() -> seq({ $ })
        } => $r
        $r.! ? ($r.!code == #TYPE_MISMATCH) ! false
      `,
      mixedTypeStream
    );
    expect(result).toBe(true);
  });
});

/** Host function returning a fresh RillStream over 5 chunks, whose dispose
 * hook increments a shared counter. createRillStream's own `disposed` guard
 * makes the hook idempotent, so any code path that calls it more than once
 * (e.g. a subsequent runtime ctx.dispose()) must not move the counter. */
function makeCountingStreamFn(counter: { count: number }): RillFunction {
  return {
    params: [],
    returnType: anyTypeValue,
    fn: (): RillStream =>
      createRillStream({
        chunks: (async function* () {
          for (const v of [1, 2, 3, 4, 5]) yield v;
        })(),
        resolve: () => Promise.resolve(null),
        dispose: () => {
          counter.count++;
        },
      }),
  };
}

describe('take() disposes a host stream exactly once (#391)', () => {
  it('take(1) disposes exactly once on early stop', async () => {
    const counter = { count: 0 };
    await run('s() -> take(1)', {
      functions: { s: makeCountingStreamFn(counter) },
    });
    expect(counter.count).toBe(1);
  });

  it('take(2) disposes exactly once on early stop', async () => {
    const counter = { count: 0 };
    await run('s() -> take(2)', {
      functions: { s: makeCountingStreamFn(counter) },
    });
    expect(counter.count).toBe(1);
  });

  it('take(2) -> seq({ $ }) disposes exactly once', async () => {
    const counter = { count: 0 };
    await run('s() -> take(2) -> seq({ $ })', {
      functions: { s: makeCountingStreamFn(counter) },
    });
    expect(counter.count).toBe(1);
  });

  it('take(0) disposes a host stream exactly once and yields []', async () => {
    const counter = { count: 0 };
    const result = await run('s() -> take(0)', {
      functions: { s: makeCountingStreamFn(counter) },
    });
    expect(result).toEqual([]);
    expect(counter.count).toBe(1);
  });

  it('take(0) on a non-iterable input halts like take(n) does', async () => {
    await expectHalt(() => run('5 -> take(0)'), { code: 'RILL_R002' });
  });

  it('take(10) beyond length disposes exactly once on full drain', async () => {
    const counter = { count: 0 };
    await run('s() -> take(10)', {
      functions: { s: makeCountingStreamFn(counter) },
    });
    expect(counter.count).toBe(1);
  });

  it('stop_when disposes exactly once (unchanged by this fix)', async () => {
    const counter = { count: 0 };
    await run('s() -> stop_when({ $ > 1 })', {
      functions: { s: makeCountingStreamFn(counter) },
    });
    expect(counter.count).toBe(1);
  });

  it('seq with an early break disposes exactly once (unchanged by this fix)', async () => {
    const counter = { count: 0 };
    await run('s() -> seq({ ($ > 2) ? break ! $ })', {
      functions: { s: makeCountingStreamFn(counter) },
    });
    expect(counter.count).toBe(1);
  });

  it('a subsequent ctx.dispose() does not increment the counter again', async () => {
    const counter = { count: 0 };
    const { context } = await runWithContext('s() -> take(1)', {
      functions: { s: makeCountingStreamFn(counter) },
    });
    expect(counter.count).toBe(1);
    await context.dispose();
    expect(counter.count).toBe(1);
  });
});

/** Host function returning a stream whose generator throws while producing
 * the 3rd chunk. A correct take(2) must resolve without ever pulling that
 * chunk. */
function makeThrowingThirdChunkStreamFn(): RillFunction {
  return {
    params: [],
    returnType: anyTypeValue,
    fn: (): RillStream =>
      createRillStream({
        chunks: (async function* () {
          yield 1;
          yield 2;
          throw new Error('3rd chunk must never be pulled by take(2)');
        })(),
        resolve: () => Promise.resolve(null),
      }),
  };
}

describe('take() never pulls beyond its cap (#417)', () => {
  it('take(2) resolves without touching a 3rd chunk that throws', async () => {
    const result = await run('s() -> take(2)', {
      functions: { s: makeThrowingThirdChunkStreamFn() },
    });
    expect(result).toEqual([1, 2]);
  });

  it('take(2) on a 3-chunk stream disposes once and observes exactly 2 chunks', async () => {
    const disposeCounter = { count: 0 };
    const observedChunks: number[] = [];
    await run('s() -> take(2)', {
      functions: {
        s: {
          params: [],
          returnType: anyTypeValue,
          fn: (): RillStream =>
            createRillStream({
              chunks: (async function* () {
                for (const v of [1, 2, 3]) {
                  observedChunks.push(v);
                  yield v;
                }
              })(),
              resolve: () => Promise.resolve(null),
              dispose: () => {
                disposeCounter.count++;
              },
            }),
        },
      },
    });
    expect(disposeCounter.count).toBe(1);
    expect(observedChunks).toEqual([1, 2]);
  });
});

const emptyStream = { functions: { e: makeStreamFn([]) } };

describe('.first() and sort() on a fresh host stream (#354)', () => {
  it('.first() steps the stream once instead of routing through isDict', async () => {
    expect(await run('s() -> .first() -> .value', streamOf12345)).toBe(1);
  });

  it('.first() -> .next() steps to the second chunk', async () => {
    expect(
      await run('s() -> .first() -> .next() -> .value', streamOf12345)
    ).toBe(2);
  });

  it('.first() on an empty stream reports done', async () => {
    expect(await run('e() -> .first() -> .done', emptyStream)).toBe(true);
  });

  it('sort materializes stream chunks via the list path', async () => {
    const result = await run('s() -> sort', streamOf12345);
    expect(result).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('take() element ceiling', () => {
  const bigList = (n: number): { functions: Record<string, RillFunction> } => ({
    functions: {
      big: {
        params: [],
        returnType: anyTypeValue,
        fn: (): RillValue => Array.from({ length: n }, (_, i) => i),
      },
    },
  });

  it('halts with #RILL_R010 when take exceeds the limit on a 15000-element list', async () => {
    await expectHalt(() => run('big() -> take(20000)', bigList(15000)), {
      code: 'RILL_R010',
      messagePattern: 'take: element count exceeded 10000 limit',
    });
  });

  it('does not let guard recover a take over the limit on a list', async () => {
    await expectHalt(
      () => run('guard { big() -> take(20000) }', bigList(15000)),
      {
        code: 'RILL_R010',
        messagePattern: 'take: element count exceeded 10000 limit',
      }
    );
  });

  it('returns 10000 elements for take(10000) on a 15000-element list', async () => {
    const result = (await run(
      'big() -> take(10000) -> .len',
      bigList(15000)
    )) as number;
    expect(result).toBe(10000);
  });

  it('returns 5 elements for take(20000) on a 5-element list', async () => {
    const result = (await run(
      'big() -> take(20000) -> .len',
      bigList(5)
    )) as number;
    expect(result).toBe(5);
  });

  it('does not let guard recover iterate -> take(15000)', async () => {
    await expectHalt(
      () => run('guard { iterate(0, { $ + 1 }) -> take(15000) }'),
      { code: 'RILL_R010', messagePattern: /exceeded 10000 step limit/ }
    );
  });
});

describe('skip() releases its input when reading the rest halts', () => {
  it('disposes a stream whose chunk kind changes after the skipped ones', async () => {
    const counter = { count: 0 };
    const stream: RillFunction = {
      params: [],
      returnType: anyTypeValue,
      fn: (): RillStream =>
        createRillStream({
          chunks: (async function* () {
            yield* [1, 2, 'a'];
          })(),
          resolve: () => Promise.resolve(null),
          dispose: () => {
            counter.count++;
          },
        }),
    };

    await expectHalt(
      () => run('s() -> skip(1)', { functions: { s: stream } }),
      {
        code: 'TYPE_MISMATCH',
      }
    );
    expect(counter.count).toBe(1);
  });
});

describe('.first() on a hand-built stream', () => {
  it('raises the held halt of an invalid .next', async () => {
    const next = createRuntimeContext().invalidate(new Error('inner'), {
      code: 'CONFLICT',
      provider: 'test',
    });
    const s: RillValue = { __rill_stream: true, done: false, next };

    await expectHalt(() => run('$s.first()', { variables: { s } }), {
      code: 'CONFLICT',
    });
  });
});
