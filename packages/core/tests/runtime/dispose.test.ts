/**
 * Rill Runtime Tests: ctx.dispose and lifecycle (FR-ERR-24)
 *
 * Specification Mapping (task 3.6):
 * - IR-13 / AC-E9: `dispose()` aborts the factory-scope signal, awaits
 *   in-flight operations with a bounded timeout, flips the disposed flag,
 *   and `isDisposed()` reports `true` thereafter. Post-dispose dispatch
 *   returns an invalid value with `.!code == #DISPOSED`.
 * - AC-B6 / EC-10: Concurrent `dispose()` calls are idempotent; both
 *   observe the same final state; dispose is performed once.
 * - EC-11: In-flight operation exceeding `DISPOSE_TIMEOUT_MS` logs a
 *   warning through `callbacks` and the dispose completes anyway.
 */

import { describe, expect, it, vi } from 'vitest';
import {
  anyTypeValue,
  createRillStream,
  createRuntimeContext,
  execute,
  parse,
  RuntimeHaltSignal,
  type ExtensionEvent,
  type RillFunction,
} from '@rcrsr/rill';
import { getStatus, isInvalid } from '../../src/runtime/core/types/status.js';
import { resolveAtom } from '../../src/runtime/core/types/atom-registry.js';
import {
  expectHalt,
  expectHaltMessage,
  expectThrowMessage,
} from '../helpers/halt.js';

/**
 * Builds a `make_stream` host function whose underlying `AsyncIterable`
 * produces one chunk and then throws on the second `next()` call,
 * simulating a genuine mid-stream host failure. Tracks whether the
 * stream's `dispose` hook fired.
 */
function makeMidStreamThrowFn(disposed: { called: boolean }): RillFunction {
  return {
    returnType: anyTypeValue,
    params: [],
    fn: () =>
      createRillStream({
        chunks: {
          [Symbol.asyncIterator]() {
            let i = 0;
            return {
              next() {
                if (i === 0) {
                  i++;
                  return Promise.resolve({ value: 1, done: false });
                }
                return Promise.reject(new Error('mid-stream boom'));
              },
            };
          },
        },
        resolve: () => Promise.resolve(0),
        dispose: () => {
          disposed.called = true;
        },
      }),
  };
}

describe('RuntimeContext.dispose (IR-13, FR-ERR-24)', () => {
  describe('IR-13: basic lifecycle', () => {
    it('resolves Promise<void>', async () => {
      const ctx = createRuntimeContext({});
      const result = await ctx.dispose();
      expect(result).toBeUndefined();
    });

    it('flips isDisposed() flag after the cascade completes', async () => {
      const ctx = createRuntimeContext({});
      expect(ctx.isDisposed()).toBe(false);
      await ctx.dispose();
      expect(ctx.isDisposed()).toBe(true);
    });

    it('aborts ctx.signal on dispose', async () => {
      const ctx = createRuntimeContext({});
      const signal = ctx.signal;
      expect(signal).toBeDefined();
      expect(signal!.aborted).toBe(false);
      await ctx.dispose();
      expect(signal!.aborted).toBe(true);
    });

    it('createDisposedResult produces an invalid value with .!code == #DISPOSED', () => {
      const ctx = createRuntimeContext({});
      const value = ctx.createDisposedResult();
      expect(isInvalid(value)).toBe(true);
      expect(getStatus(value).code).toBe(resolveAtom('DISPOSED'));
    });
  });

  describe('AC-E9: post-dispose dispatch returns #DISPOSED', () => {
    it('host function invocation after dispose halts #DISPOSED without running the body', async () => {
      let bodyCalls = 0;
      const ctx = createRuntimeContext({
        functions: {
          probe: {
            returnType: anyTypeValue,
            params: [],
            fn: () => {
              bodyCalls += 1;
              return 'hit';
            },
          },
        },
      });

      const primed = await execute(parse('probe()'), ctx);
      expect(primed.result).toBe('hit');
      expect(bodyCalls).toBe(1);

      await ctx.dispose();
      expect(ctx.isDisposed()).toBe(true);

      await expectHalt(() => execute(parse('probe()'), ctx), {
        code: 'DISPOSED',
      });
      expect(bodyCalls).toBe(1);
    });
  });

  describe('AC-B6 / EC-10: concurrent dispose idempotency', () => {
    it('returns the same promise for overlapping dispose calls', () => {
      const ctx = createRuntimeContext({});
      const p1 = ctx.dispose();
      const p2 = ctx.dispose();
      // Idempotent: the second call reuses the in-flight promise.
      expect(p1).toBe(p2);
    });

    it('both concurrent dispose calls observe isDisposed == true', async () => {
      const ctx = createRuntimeContext({});
      const results = await Promise.all([ctx.dispose(), ctx.dispose()]);
      expect(results).toEqual([undefined, undefined]);
      expect(ctx.isDisposed()).toBe(true);
    });

    it('sequential dispose after the first is a no-op', async () => {
      const ctx = createRuntimeContext({});
      await ctx.dispose();
      expect(ctx.isDisposed()).toBe(true);
      // Second call resolves immediately with the cached promise; does
      // not re-abort or re-wait.
      await ctx.dispose();
      expect(ctx.isDisposed()).toBe(true);
    });

    it('abort cascades exactly once even when dispose is invoked concurrently', async () => {
      const ctx = createRuntimeContext({});
      // Attach a listener to prove the signal is aborted. AbortSignal's
      // 'abort' event fires at most once per signal; the listener call
      // count is the source of truth for "dispose performed once".
      let abortFired = 0;
      ctx.signal!.addEventListener('abort', () => {
        abortFired += 1;
      });

      await Promise.all([ctx.dispose(), ctx.dispose(), ctx.dispose()]);
      expect(abortFired).toBe(1);
    });
  });

  describe('EC-11: in-flight timeout warning', () => {
    it('logs a dispose_timeout event when in-flight exceeds DISPOSE_TIMEOUT_MS', async () => {
      const events: ExtensionEvent[] = [];
      const ctx = createRuntimeContext({
        callbacks: {
          onLog: () => {},
          onLogEvent: (ev) => {
            events.push(ev);
          },
        },
      });

      // A never-resolving promise simulates an in-flight op that will
      // outlive the dispose timeout. trackInflight registers it with the
      // lifecycle's bookkeeping set.
      const neverSettle = new Promise<void>(() => {});
      ctx.trackInflight(neverSettle);

      // Use fake timers to advance past the 5000ms bound inside
      // performDispose without waiting real time. Run the dispose in
      // parallel so we can trigger the timeout deterministically.
      vi.useFakeTimers();
      try {
        const disposePromise = ctx.dispose();
        // Advance past the internal DISPOSE_TIMEOUT_MS (5000).
        await vi.advanceTimersByTimeAsync(5001);
        await disposePromise;
      } finally {
        vi.useRealTimers();
      }

      expect(ctx.isDisposed()).toBe(true);
      // Warning fired through the structured onLogEvent channel.
      const timeoutEvent = events.find(
        (e) => e.event === 'dispose_timeout' && e.subsystem === 'runtime'
      );
      expect(timeoutEvent).toBeDefined();
      expect((timeoutEvent as { timeoutMs?: number }).timeoutMs).toBe(5000);
    });

    it('falls back to onLog when onLogEvent is not installed', async () => {
      const logs: string[] = [];
      const ctx = createRuntimeContext({
        callbacks: {
          onLog: (msg) => {
            logs.push(msg);
          },
        },
      });

      const neverSettle = new Promise<void>(() => {});
      ctx.trackInflight(neverSettle);

      vi.useFakeTimers();
      try {
        const disposePromise = ctx.dispose();
        await vi.advanceTimersByTimeAsync(5001);
        await disposePromise;
      } finally {
        vi.useRealTimers();
      }

      expect(ctx.isDisposed()).toBe(true);
      const warning = logs.find((l) => l.includes('dispose()'));
      expect(warning).toBeDefined();
      expect(warning).toMatch(/exceeded .* waiting for in-flight/);
    });
  });

  describe('trackInflight defensive behaviour', () => {
    it('is a no-op when dispose has already started', async () => {
      const ctx = createRuntimeContext({});
      await ctx.dispose();
      // After dispose, trackInflight should silently ignore new work.
      expect(() => ctx.trackInflight(Promise.resolve())).not.toThrow();
    });

    it('settled promises are removed from the inflight set', async () => {
      const ctx = createRuntimeContext({});
      const p = Promise.resolve();
      ctx.trackInflight(p);
      // Let microtasks flush so the settle handler removes the entry.
      await p;
      await Promise.resolve();
      // Subsequent dispose does not wait; completes immediately.
      await ctx.dispose();
      expect(ctx.isDisposed()).toBe(true);
    });
  });

  describe('mid-stream host throw disposes and halts (not silently swallowed)', () => {
    it('a stream that throws inside seq disposes and halts the statement', async () => {
      const disposed = { called: false };
      let markRan = false;
      const ctx = createRuntimeContext({
        functions: {
          make_stream: makeMidStreamThrowFn(disposed),
          mark: {
            returnType: anyTypeValue,
            params: [],
            fn: () => ((markRan = true), null),
          },
        },
      });
      const script = parse(
        'make_stream() -> seq({ $ }) => $r\nmark() => $after'
      );

      let caught: unknown;
      try {
        await execute(script, ctx);
      } catch (e) {
        caught = e;
      }

      expect(disposed.called).toBe(true);
      expect(markRan).toBe(false);
      expect(caught).toBeInstanceOf(RuntimeHaltSignal);
      expect((caught as Error).message).toContain('mid-stream boom');
    });

    it('a stream that throws inside fold disposes and halts the statement', async () => {
      const disposed = { called: false };
      let markRan = false;
      const ctx = createRuntimeContext({
        functions: {
          make_stream: makeMidStreamThrowFn(disposed),
          mark: {
            returnType: anyTypeValue,
            params: [],
            fn: () => ((markRan = true), null),
          },
        },
      });
      const script = parse(
        'make_stream() -> fold(0, { $@ + $ }) => $r\nmark() => $after'
      );

      let caught: unknown;
      try {
        await execute(script, ctx);
      } catch (e) {
        caught = e;
      }

      expect(disposed.called).toBe(true);
      expect(markRan).toBe(false);
      expect(caught).toBeInstanceOf(RuntimeHaltSignal);
      expect((caught as Error).message).toContain('mid-stream boom');
    });
  });
});

describe('a halt while $s() drains a stream', () => {
  it.each([
    ['a null chunk', [1, null], () => Promise.resolve(0), expectHaltMessage],
    [
      'a failing resolve',
      [1],
      () => Promise.reject(new Error('boom')),
      expectThrowMessage,
    ],
    ['a null resolution', [1], () => Promise.resolve(null), expectHaltMessage],
  ])(
    'releases the stream once after %s',
    async (_name, chunks, resolve, expectFailure) => {
      let releases = 0;
      const ctx = createRuntimeContext({
        functions: {
          make_stream: {
            returnType: anyTypeValue,
            params: [],
            fn: () =>
              createRillStream({
                chunks: (async function* () {
                  yield* chunks;
                })(),
                resolve,
                dispose: () => {
                  releases++;
                },
              }),
          },
        },
      });
      await expectFailure(
        () => execute(parse('make_stream() => $s\n$s()'), ctx),
        /boom|null/
      );
      expect(releases).toBe(1);
      await ctx.dispose();
      expect(releases).toBe(1);
    }
  );
});

describe('a stream whose dispose hook fails', () => {
  const failingDispose = (chunks: readonly (number | null)[]) =>
    createRuntimeContext({
      functions: {
        make_stream: {
          returnType: anyTypeValue,
          params: [],
          fn: () =>
            createRillStream({
              chunks: (async function* () {
                yield* chunks as number[];
              })(),
              resolve: () => Promise.resolve(0),
              dispose: () => {
                throw new Error('dispose boom');
              },
            }),
        },
      },
    });

  it.each([
    'make_stream() => $s\n$s()',
    'make_stream() -> seq({ $ })',
    'make_stream() -> fan({ $ })',
    'make_stream() -> take(2)',
    'make_stream() -> skip(2)',
  ])('reports the halt that %s raised', async (source) => {
    await expectHaltMessage(
      () => execute(parse(source), failingDispose([1, null])),
      /chunk at index 1/
    );
  });

  it('reports the dispose failure when nothing else halted', async () => {
    await expectHaltMessage(
      () => execute(parse('make_stream() -> take(1)'), failingDispose([1])),
      /dispose boom/
    );
  });
});
