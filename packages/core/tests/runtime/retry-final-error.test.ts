/**
 * Rill Runtime Tests: exhausted retry surfaces the FINAL attempt's error
 *
 * An exhausted `retry(attempts: N)` must return the LAST attempt's invalid
 * value (its `#code` / message), not the first attempt's, while still
 * carrying one `guard-caught` frame per attempt (N frames total).
 *
 * Regression guard: a prior implementation seeded the returned invalid
 * value from attempt 1 and only appended frames on later attempts, so
 * `.!code` / `.!message` described the first failure instead of the final
 * one.
 */

import { describe, expect, it } from 'vitest';
import {
  anyTypeValue,
  createRuntimeContext,
  execute,
  parse,
} from '@rcrsr/rill';
import type { RillFunction, RillValue } from '@rcrsr/rill';
import { getStatus, isInvalid } from '../../src/runtime/core/types/status.js';
import { resolveAtom } from '../../src/runtime/core/types/atom-registry.js';
import { expectHalt } from '../helpers/halt.js';
import { run } from '../helpers/runtime.js';

/**
 * A host function that returns a different value on each call, driven by a
 * shared call counter, so successive retry attempts fail differently.
 */
function makeSequenceFn(values: RillValue[]): RillFunction {
  let call = 0;
  return {
    params: [],
    returnType: anyTypeValue,
    fn: () => {
      const v = values[Math.min(call, values.length - 1)];
      call += 1;
      return v ?? null;
    },
  };
}

describe('Retry exhaustion surfaces the final attempt (bug #271)', () => {
  it('message reflects the LAST attempt, not the first, with N frames', async () => {
    // Attempt 1 fails converting "first", attempt 2 converting "second".
    const flaky = makeSequenceFn(['first', 'second']);

    const result = await run(
      `
        retry(attempts: 2) { flaky() -> number } => $r
        $r
      `,
      { functions: { flaky } }
    );

    expect(isInvalid(result)).toBe(true);
    const status = getStatus(result);

    // The final failure's message must win, not attempt 1's.
    expect(status.message).toContain('second');
    expect(status.message).not.toContain('first');

    // Two attempts => two guard-caught frames, all tagged fn === 'retry'.
    const guardCaught = status.trace.filter((f) => f.kind === 'guard-caught');
    expect(guardCaught.length).toBe(2);
    for (const frame of guardCaught) {
      expect(frame.fn).toBe('retry');
    }
  });

  it('.!message probe surfaces the final attempt', async () => {
    const flaky = makeSequenceFn(['first', 'second']);

    const message = await run(
      `
        retry(attempts: 2) { flaky() -> number } => $r
        $r.!message
      `,
      { functions: { flaky } }
    );

    expect(message).toContain('second');
    expect(message).not.toContain('first');
  });

  it('.!code reflects the LAST attempt when attempts fail with different codes', async () => {
    // The body fails with a different error code on each attempt:
    //   attempt 1 : the host returns an invalid #TIMEOUT value, and reading
    //               it halts with that code.
    //   attempt 2 : converting "hi" to a number halts with RILL-R038.
    let call = 0;
    const flaky: RillFunction = {
      returnType: anyTypeValue,
      params: [],
      fn: () => {
        call += 1;
        if (call > 1) return 'hi';
        return ctx.invalidate(new Error('slow'), {
          code: 'TIMEOUT',
          provider: 'test',
        });
      },
    };

    const src = `
      retry(attempts: 2) { flaky() -> number } => $r
      $r
    `;
    const ast = parse(src);
    const ctx = createRuntimeContext({ functions: { flaky } });
    const result = (await execute(ast, ctx)).result;

    expect(isInvalid(result)).toBe(true);
    const status = getStatus(result);

    // Final attempt's code and message win, not the first attempt's.
    expect(status.code).toBe(resolveAtom('RILL_R038'));
    expect(status.code).not.toBe(resolveAtom('TIMEOUT'));
    expect(status.message).toContain('cannot convert string');

    // Still N guard-caught frames for N attempts.
    const guardCaught = status.trace.filter((f) => f.kind === 'guard-caught');
    expect(guardCaught.length).toBe(2);
  });

  it.each([
    ['str', /Arithmetic requires number, got string/],
    [[1], /Arithmetic requires number, got list/],
  ])(
    'lets a script mistake on %j escape on the first attempt',
    async (value, messagePattern) => {
      let calls = 0;
      const flaky: RillFunction = {
        returnType: anyTypeValue,
        params: [],
        fn: () => {
          calls += 1;
          return value;
        },
      };

      await expectHalt(
        () =>
          run('guard { retry(attempts: 2) { flaky() + 1 } }', {
            functions: { flaky },
          }),
        { code: 'RILL_R002', messagePattern }
      );
      expect(calls).toBe(1);
    }
  );
});
