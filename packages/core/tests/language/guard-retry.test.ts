/* oxlint-disable vitest/no-standalone-expect -- tests are registered through rule(...).it, which the plugin does not recognise */
/**
 * Rill Language Tests: Guard / Retry Recovery Blocks (Phase 2, Task 2.3)
 *
 * Covers:
 * - AC-4  : `guard { body }` returns body result when body completes.
 * - AC-5  : `retry(attempts: 3) { body }` returns on second attempt; body ran twice.
 * - AC-B1 : Empty-valued guard body returns the valid empty value.
 * - AC-B2 : `retry(attempts: 0)` (engineer-consistent choice). Source-level parser
 *           rejects `retry(attempts: 0)` with RILL-P004, so we verify that rejection
 *           AND exercise the runtime `RETRY_MIN_ATTEMPTS` fallback via a
 *           direct evaluator call to the RetryBlock path. The runtime
 *           fallback produces an invalid `#R001`.
 * - AC-B3 : `retry(attempts: 1)` runs the body exactly once.
 * - AC-B4 : Nested guards append N `guard-caught` frames without stack
 *           overflow (100 deep; see ASSUMPTION below).
 * - AC-E2 : `guard { error "..." }` does NOT catch (EC-8).
 * - AC-E3 : `guard { assert false ... }` does NOT catch (EC-9).
 * - AC-E7 : `guard(on: list[#AUTH]) { halt_other }` propagates a halt
 *           whose code does not match the filter.
 * - AC-E8 : `retry(attempts: 3) { halt }` exhausted -> invalid with 3 guard-caught
 *           frames.
 * - EC-14 : `guard(on: list[#X_bad])` (name outside the core error set)
 *           emits a RecoveryErrorNode whose runtime materialisation is `#R001`.
 * - `on:` accepts one core error atom or `list[...]` of them. An empty list or
 *   a name outside the core error set is RILL-P004; a catchable halt matches
 *   by code name.
 *
 * Halt producers used by the tests:
 *   - `$x.field` where `$x` is invalid. We obtain an invalid value via the
 *     parse-recovery path: `guard(on: list[#NOT_A_CODE]) { 1 }` names a code
 *     outside the core error set, so it parses as a
 *     RecoveryErrorNode which the runtime materialises as a `#R001`
 *     invalid dict `{}` (see core.ts case 'RecoveryError').
 */

import { describe, expect, it } from 'vitest';
import {
  createRuntimeContext,
  execute,
  parse,
  parseWithRecovery,
} from '@rcrsr/rill';
import {
  getStatus,
  invalidate,
  isInvalid,
} from '../../src/runtime/core/types/status.js';
import { resolveAtom } from '../../src/runtime/core/types/atom-registry.js';
import { createTraceFrame } from '../../src/runtime/core/types/trace.js';
import { RuntimeHaltSignal } from '../../src/runtime/core/types/halt.js';
import { run } from '../helpers/runtime.js';
import { expectHalt } from '../helpers/halt.js';
import { rule } from '../helpers/rule.js';

/**
 * Produce an invalid RillValue via parse-recovery. The selector in
 * `guard(on: list[#NOT_A_CODE]) { 1 }` is outside the core error set, so
 * the parser emits a
 * RecoveryErrorNode that the runtime materialises as `{}` with a
 * `#R001` status.
 *
 * Use this helper for scripts that must tolerate parse-recovery nodes
 * via `parseWithRecovery` rather than the strict `parse` path.
 */
async function runRecovered(src: string): Promise<unknown> {
  const parsed = parseWithRecovery(src);
  const ctx = createRuntimeContext({});
  const result = await execute(parsed.ast, ctx);
  return result.result;
}

describe('Guard block (AC-4)', () => {
  rule('guard.pass').it(
    'returns body result when body completes without halting',
    async () => {
      const result = await run('guard { "value" }');
      expect(result).toBe('value');
    }
  );

  it('AC-4: pipe through host fn inside guard returns the host result', async () => {
    const result = await run(`
      guard {
        "hello" -> .upper
      }
    `);
    expect(result).toBe('HELLO');
  });

  it('AC-4: captures inside the guard body propagate normally on success', async () => {
    const result = await run(`
      guard {
        42 => $n
        $n
      }
    `);
    expect(result).toBe(42);
  });
});

describe('Retry block (AC-5, AC-B3)', () => {
  it('AC-B3: `retry(attempts: 1)` runs the body exactly once on success', async () => {
    // The body has no halt, so a single execution suffices.
    const result = await run('retry(attempts: 1) { "ok" }');
    expect(result).toBe('ok');
  });

  rule('retry.success').it(
    'AC-5: `retry(attempts: 3)` halting once then succeeding returns after 2 executions',
    async () => {
      // First invocation throws a catchable RuntimeHaltSignal directly;
      // second invocation returns "ok". The retry mixin catches the halt
      // on attempt 1, retries, and returns the success on attempt 2.
      let callCount = 0;
      const result = await run(
        `
      retry(attempts: 3) {
        try_twice()
      }
    `,
        {
          functions: {
            try_twice: {
              params: [],
              returnType: { __type: 'any' } as never,
              fn: () => {
                callCount++;
                if (callCount === 1) {
                  // Fabricate a catchable invalid and halt. The trace frame
                  // records the synthetic `host` origin so the invalid
                  // carries a well-formed sidecar.
                  const invalid = invalidate(
                    {},
                    { code: 'TIMEOUT', provider: 'try_twice' },
                    createTraceFrame({
                      site: '<test>',
                      kind: 'host',
                      fn: 'try_twice',
                    })
                  );
                  throw new RuntimeHaltSignal(invalid, true);
                }
                return 'ok';
              },
            },
          },
        }
      );
      expect(callCount).toBe(2);
      expect(result).toBe('ok');
    }
  );
});

describe('Guard empty-valued body (AC-B1)', () => {
  it('AC-B1: guard body returning empty string returns a valid empty string', async () => {
    // Source-level parser rejects `guard { }` (empty block: RILL-P004).
    // AC-B1 is about returning an empty-VALUE result, not a zero-statement
    // body. We use `""` (the empty string) as the body's terminating
    // expression. The result is a valid empty string.
    const result = await run('guard { "" }');
    expect(result).toBe('');
  });

  it('AC-B1: guard returning an empty dict is a valid empty dict', async () => {
    const result = await run('guard { dict[] }');
    expect(result).toEqual({});
  });

  it('AC-B1: source-level `guard { }` (zero statements) is a parse error', () => {
    expect(() => parse('guard { }')).toThrow(/Empty blocks are not allowed/);
  });
});

describe('Retry zero / negative attempts (AC-B2)', () => {
  rule('retry.attempts').it(
    'AC-B2 (parser): `retry(attempts: 0)` is a parse error (RILL-P004)',
    () => {
      // The parser enforces attempts >= 1 at source level, so `retry(attempts: 0)`
      // never reaches the runtime. The runtime also rejects a non-positive
      // count for hosts that synthesise RetryBlock nodes directly. See next case.
      expect(() => parse('retry(attempts: 0) { "x" }')).toThrow(
        /positive integer/
      );
    }
  );

  it('AC-B2 (runtime): a synthesised RetryBlock with attempts=0 halts #INVALID_INPUT', async () => {
    // Bypass the parser's positive-integer guard by editing the parsed
    // attempts literal, as a host that builds its own AST might.
    const ast = parse('retry(attempts: 1) { "placeholder" }');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const stmt = ast.statements[0] as any;
    // Statement -> expression (PipeChain) -> head (PostfixExpr) -> primary
    const retry = stmt.expression.head.primary;
    expect(retry.type).toBe('RetryBlock');
    retry.options.entries[0].value.head.primary.value = 0;

    const ctx = createRuntimeContext({});
    await expectHalt(() => execute(ast, ctx), { code: 'INVALID_INPUT' });
  });
});

describe('Nested guard frame appends (AC-B4)', () => {
  it('AC-B4: 100-deep guard/halt nesting appends 100 guard-caught frames without overflow', async () => {
    // [ASSUMPTION] Plan permits lowering 1000 -> 100: parser allocates AST
    // nodes eagerly and the source string grows linearly, so exercising
    // 100 frames proves no accidental stack growth while keeping parse
    // and evaluate budgets small. No recursive evaluator is used: each
    // guard is a sibling expression statement, not a nested block.
    //
    // Each statement independently produces an invalid via parse-recovery
    // and catches it with a guard. We then read `$out.!trace` after
    // accumulating N guard-caught frames by RE-raising the invalid
    // through access on the prior result, re-guarded, once per layer.
    //
    // Construction: build a pipeline
    //   guard(on: list[#NOT_A_CODE]) { 1 } => $err
    //   guard { $err.a } => $g1
    //   guard { $g1.a } => $g2
    //   ...
    //   guard { $g<N-1>.a } => $gN
    //   $gN.!trace
    // Each `guard { $gk.a }` appends ONE guard-caught frame to the
    // running invalid (the access also adds an access frame). We only
    // count guard-caught frames to satisfy AC-B4.
    const depth = 100;
    const lines: string[] = ['guard(on: list[#NOT_A_CODE]) { 1 } => $g0'];
    for (let i = 1; i <= depth; i++) {
      lines.push(`guard { $g${i - 1}.a } => $g${i}`);
    }
    lines.push(`$g${depth}.!trace`);
    const src = lines.join('\n');
    const trace = (await runRecovered(src)) as Array<{ kind: string }>;
    const guardCaught = trace.filter((f) => f.kind === 'guard-caught');
    expect(guardCaught.length).toBe(depth);
  });
});

describe('Non-catchable halts: `error` and `assert` (AC-E2, AC-E3)', () => {
  rule('halt.non-catchable', 'guard.non-catchable', 'error.non-catchable').it(
    'AC-E2 / EC-8: `guard { error "msg" }` propagates the error',
    async () => {
      await expect(run('guard { error "boom" }')).rejects.toThrow('boom');
    }
  );

  rule('halt.non-catchable', 'guard.non-catchable', 'assert.non-catchable').it(
    'AC-E3 / EC-9: `guard { assert false "msg" }` propagates the assertion',
    async () => {
      await expect(
        run('guard { false -> assert $ "must be true" }')
      ).rejects.toThrow(/must be true/);
    }
  );

  rule('retry.guard').it(
    'AC-E2: retry does not swallow a non-catchable error either',
    async () => {
      await expect(run('retry(attempts: 3) { error "boom" }')).rejects.toThrow(
        'boom'
      );
    }
  );
});

describe('Guard `<on:>` filter (AC-E7)', () => {
  it('AC-E7: guard(on: list[#AUTH]) does not catch a non-matching (#R001) halt', async () => {
    // Parse-recovery produces #R001 halts. Guarding on #AUTH must let
    // the halt propagate, surfacing as a thrown RuntimeHaltSignal; the
    // `run` helper unwraps it into a rejected promise.
    const src = `
      guard(on: list[#NOT_A_CODE]) { 1 } => $x
      guard(on: list[#AUTH]) { $x.foo }
    `;
    // The invalid value's access halt is catchable, but its code is
    // #R001 which is not in {#AUTH}. The signal propagates; runHelper
    // surfaces it as a rejected promise.
    await expect(
      (async () => {
        const parsed = parseWithRecovery(src);
        const ctx = createRuntimeContext({});
        return (await execute(parsed.ast, ctx)).result;
      })()
    ).rejects.toBeDefined();
  });

  rule('halt.error-code').it(
    'AC-E7 inverse: guard(on: list[#R001]) catches the matching halt',
    async () => {
      const src = `
      guard(on: list[#NOT_A_CODE]) { 1 } => $x
      guard(on: list[#R001]) { $x.foo }
    `;
      const result = await runRecovered(src);
      expect(isInvalid(result as never)).toBe(true);
      expect(getStatus(result as never).code).toBe(resolveAtom('R001'));
    }
  );
});

describe('Retry exhaustion (AC-E8)', () => {
  rule('retry.exhaust', 'retry.trace').it(
    'AC-E8: `retry(attempts: 3) { halt }` returns invalid with 3 guard-caught frames',
    async () => {
      // Each failed attempt adds ONE guard-caught frame plus one access
      // frame (from the `.foo` access that produced the halt).
      const src = `
      guard(on: list[#NOT_A_CODE]) { 1 } => $x
      retry(attempts: 3) { $x.foo }
    `;
      const result = await runRecovered(src);
      expect(isInvalid(result as never)).toBe(true);
      const frames = getStatus(result as never).trace;
      const guardCaught = frames.filter((f) => f.kind === 'guard-caught');
      expect(guardCaught.length).toBe(3);
      // All guard-caught frames should carry fn === 'retry' per recovery.ts
      // convention distinguishing retry from guard at frame creation.
      for (const frame of guardCaught) {
        expect(frame.fn).toBe('retry');
      }
    }
  );
});

describe('Guard with on-codes outside the core error set (EC-14)', () => {
  it('EC-14: `guard(on: list[#X_bad]) { body }` parses to a RecoveryErrorNode', () => {
    // `X_bad` is a valid atom name but not a core error code. Parser emits
    // a RecoveryErrorNode for the whole construct.
    const result = parseWithRecovery('guard(on: list[#X_bad]) { "ok" }');
    expect(result.success).toBe(false);
    const stmt = result.ast.statements[0];
    expect(stmt).toBeDefined();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const expr = (stmt as any).expression;
    const primary = expr.head.primary;
    expect(primary.type).toBe('RecoveryError');
    expect((primary as { message: string }).message).toMatch(
      /not a core error code/
    );
  });

  it('EC-14 (runtime): a RecoveryErrorNode guard materialises as invalid #R001', async () => {
    const result = await runRecovered('guard(on: list[#X_bad]) { "ok" }');
    expect(isInvalid(result as never)).toBe(true);
    expect(getStatus(result as never).code).toBe(resolveAtom('R001'));
  });
});

describe('Recovery composed with default operator (??)', () => {
  rule('halt.catchable', 'guard.catch').it(
    'guard catching type-coercion halt falls back via ??',
    async () => {
      const result = await run('guard { "a" -> number } ?? 0');
      expect(result).toBe(0);
      expect(isInvalid(result as never)).toBe(false);
    }
  );
  it('guard fallback to string default', async () => {
    const result = await run('guard { "a" -> number } ?? "fallback"');
    expect(result).toBe('fallback');
    expect(isInvalid(result as never)).toBe(false);
  });
  it('retry exhaustion falls back via ??', async () => {
    const result = await run('retry(attempts: 2) { "a" -> number } ?? 0');
    expect(result).toBe(0);
    expect(isInvalid(result as never)).toBe(false);
  });
  it('retry exhaustion falls back to string', async () => {
    const result = await run('retry(attempts: 3) { "a" -> number } ?? "x"');
    expect(result).toBe('x');
    expect(isInvalid(result as never)).toBe(false);
  });
  it('filtered guard catches matching code and falls back', async () => {
    const result = await run(
      'guard(on: list[#RILL_R038]) { "a" -> number } ?? 0'
    );
    expect(result).toBe(0);
    expect(isInvalid(result as never)).toBe(false);
  });
  it('successful guard body bypasses ??', async () => {
    const result = await run('guard { "ok" } ?? "fb"');
    expect(result).toBe('ok');
    expect(isInvalid(result as never)).toBe(false);
  });
  it('successful retry body bypasses ??', async () => {
    const result = await run('retry(attempts: 1) { 42 } ?? 0');
    expect(result).toBe(42);
    expect(isInvalid(result as never)).toBe(false);
  });
  it('guard body with method chain succeeds and bypasses ??', async () => {
    const result = await run('guard { "hello" -> .upper } ?? "fb"');
    expect(result).toBe('HELLO');
    expect(isInvalid(result as never)).toBe(false);
  });
  it('?? default can be a computed expression', async () => {
    const result = await run('guard { "a" -> number } ?? (1 + 2)');
    expect(result).toBe(3);
    expect(isInvalid(result as never)).toBe(false);
  });
  it('?? default can be a list', async () => {
    const result = await run('guard { "a" -> number } ?? list[1, 2]');
    expect(result).toEqual([1, 2]);
    expect(isInvalid(result as never)).toBe(false);
  });
  it('?? default can reference a variable', async () => {
    const result = await run(`
      "backup" => $d
      guard { "a" -> number } ?? $d
    `);
    expect(result).toBe('backup');
    expect(isInvalid(result as never)).toBe(false);
  });
  it('?? does not swallow error from guard body', async () => {
    await expect(run('guard { error "boom" } ?? "fb"')).rejects.toThrow('boom');
  });
  it('?? does not swallow non-matching halt from filtered guard', async () => {
    const src = `
      guard(on: list[#NOT_A_CODE]) { 1 } => $x
      guard(on: list[#AUTH]) { $x.foo } ?? "fb"
    `;
    await expect(
      (async () => {
        const parsed = parseWithRecovery(src);
        const ctx = createRuntimeContext({});
        return (await execute(parsed.ast, ctx)).result;
      })()
    ).rejects.toBeInstanceOf(RuntimeHaltSignal);
  });
  it('?? fallback value is chainable', async () => {
    const result = await run('(guard { "a" -> number } ?? "fb") -> .upper');
    expect(result).toBe('FB');
    expect(isInvalid(result as never)).toBe(false);
  });
});

describe('Guard and retry `on:` filter over the core error set', () => {
  function parseErrorOf(src: string): { errorId: string; message: string } {
    try {
      parse(src);
    } catch (e) {
      const err = e as { errorId: string; message: string };
      return { errorId: err.errorId, message: err.message };
    }
    throw new Error('expected parse to throw');
  }

  it('guard returns the body value when nothing halts', async () => {
    expect(await run('guard { 1 }')).toBe(1);
  });

  it('guard(on: list[#RILL_R002]) does not catch division by zero', async () => {
    await expectHalt(() => run('guard(on: list[#RILL_R002]) { 1 / 0 } ?? 9'), {
      code: 'RILL_R002',
      messagePattern: 'Division by zero',
    });
  });

  rule('guard.selector').it(
    'guard(on: list[#TIMEOUT]) propagates a non-matching halt',
    async () => {
      await expect(
        run('guard(on: list[#TIMEOUT]) { "a" -> number }')
      ).rejects.toMatchObject({ errorId: 'RILL-R038' });
    }
  );

  it('guard(on: #TIMEOUT) returns the body value when nothing halts', async () => {
    expect(await run('guard(on: #TIMEOUT) { 1 }')).toBe(1);
  });

  it('guard(on: #RILL_R002) does not catch division by zero', async () => {
    await expectHalt(() => run('guard(on: #RILL_R002) { 1 / 0 } ?? 9'), {
      code: 'RILL_R002',
      messagePattern: 'Division by zero',
    });
  });

  it('retry(attempts: 2, on: #TIMEOUT) returns the body value', async () => {
    expect(await run('retry(attempts: 2, on: #TIMEOUT) { 1 }')).toBe(1);
  });

  rule('guard.selector', 'guard.on-single').it(
    'guard(on: #RILL_R038) catches a halt carrying that code and passes others',
    async () => {
      expect(
        await run('guard(on: #RILL_R038) { "a" -> number } => $r\n$r.!')
      ).toBe(true);
      await expectHalt(() => run('guard(on: #TIMEOUT) { "a" -> number }'), {
        code: 'RILL_R038',
      });
    }
  );

  rule('guard.on-runtime').it(
    'halts #INVALID_INPUT for a computed empty on list',
    async () => {
      await expectHalt(() => run('list[] => $c\nguard(on: $c) { 1 }'), {
        code: 'INVALID_INPUT',
      });
    }
  );

  rule('guard.on-runtime').it(
    'halts #TYPE_MISMATCH for a computed on atom outside the core set',
    async () => {
      await expectHalt(() => run('#FOO => $c\nguard { guard(on: $c) { 1 } }'), {
        code: 'TYPE_MISMATCH',
      });
    }
  );

  it('accepts a computed on list of core codes', async () => {
    expect(
      await run(
        'list[#RILL_R038, #AUTH] => $c\nguard(on: $c) { "a" -> number } => $r\n$r.!'
      )
    ).toBe(true);
  });

  rule('guard.on-codes', 'guard.on-empty').it(
    'rejects a written #FOO on atom and a written empty list with RILL-P004',
    () => {
      expect(parseErrorOf('guard(on: #FOO) { 1 }').errorId).toBe('RILL-P004');
      expect(parseErrorOf('guard(on: list[]) { 1 }').errorId).toBe('RILL-P004');
    }
  );

  it('rejects guard(on: list[]) with RILL-P004 and recovers to a RecoveryError node', () => {
    const err = parseErrorOf('guard(on: list[]) { 1 / 0 }');
    expect(err.errorId).toBe('RILL-P004');
    const result = parseWithRecovery('guard(on: list[]) { 1 / 0 }');
    expect(result.success).toBe(false);
    const expr = (
      result.ast.statements[0] as unknown as {
        expression: { head: { primary: { type: string } } };
      }
    ).expression;
    expect(expr.head.primary.type).toBe('RecoveryError');
  });

  it.each([
    'guard(on: list[#NOT_A_CODE]) { 1 }',
    'guard(on: #NOT_A_CODE) { 1 }',
    'retry(attempts: 2, on: list[#NOT_A_CODE]) { 1 }',
  ])('rejects %j with RILL-P004 naming #NOT_A_CODE', (src) => {
    const err = parseErrorOf(src);
    expect(err.errorId).toBe('RILL-P004');
    expect(err.message).toContain('#NOT_A_CODE');
  });

  it('a misspelled code in a comparison halts #TYPE_MISMATCH', async () => {
    await expectHalt(
      () => run('guard { "a" -> number } => $r\n$r.!code == #TIMEUOT'),
      { code: 'TYPE_MISMATCH' }
    );
  });
});

describe('Guard and retry placement, signals, and traces', () => {
  rule('guard.not-target').it(
    'rejects guard as a pipe target with RILL-P001',
    () => {
      expect(() => parse('7 -> guard { $ }')).toThrow(
        expect.objectContaining({ errorId: 'RILL-P001' })
      );
    }
  );

  rule('retry.not-target').it(
    'rejects retry as a pipe target with RILL-P001',
    () => {
      expect(() => parse('7 -> retry(attempts: 2) { $ }')).toThrow(
        expect.objectContaining({ errorId: 'RILL-P001' })
      );
    }
  );

  rule('guard.dollar').it(
    'the body sees the $ bound where guard stands',
    async () => {
      expect(await run('7 -> { guard { $ * 2 } }')).toBe(14);
      expect(await run('7 -> { retry(attempts: 2) { $ + 1 } }')).toBe(8);
    }
  );

  rule('guard.signals').it(
    'break and return pass through guard and retry',
    async () => {
      expect(
        await run('list[1, 2, 3] -> seq({ guard { ($ == 2) ? break\n$ } })')
      ).toEqual([1]);
      expect(
        await run(
          'list[1, 2, 3] -> seq({ retry(attempts: 2) { ($ == 2) ? break\n$ } })'
        )
      ).toEqual([1]);
      expect(
        await run('fn(x) { guard { $x -> return }\n9 } => $f\n$f(5)')
      ).toBe(5);
    }
  );

  rule('retry.attempts-name').it(
    'attempts counts every run, and limit is not an option',
    async () => {
      let calls = 0;
      const result = await run(
        'retry(attempts: 2) { count() -> number } => $r\n$r.!',
        {
          functions: {
            count: {
              params: [],
              returnType: { __type: 'any' } as never,
              fn: () => {
                calls++;
                return 'x';
              },
            },
          },
        }
      );
      expect(result).toBe(true);
      expect(calls).toBe(2);
      await expectHalt(() => run('retry(limit: 2) { 1 }'), {
        code: 'TYPE_MISMATCH',
      });
    }
  );

  rule(
    'invalid-value.trace-order',
    'invalid-value.trace-access',
    'invalid-value.trace-catch'
  ).it(
    'access and each catch append frames after the earlier ones',
    async () => {
      const first = (await run(
        'guard { "a" -> number } => $r\n$r.!trace -> seq({ "{$.kind}:{$.fn}" })'
      )) as string[];
      const second = (await run(
        'guard { "a" -> number } => $r\nguard { $r + 1 } => $s\n$s.!trace -> seq({ "{$.kind}:{$.fn}" })'
      )) as string[];
      expect(first.slice(1)).toEqual(['guard-caught:guard']);
      expect(second.slice(0, first.length)).toEqual(first);
      expect(second.slice(first.length).map((f) => f.split(':')[0])).toEqual([
        'access',
        'guard-caught',
      ]);
      expect(second[second.length - 1]).toBe('guard-caught:guard');
    }
  );
});

describe('Guard and arithmetic or control-flow halts', () => {
  it('catches an arithmetic result past the number range', async () => {
    const result = await run('guard { $big * 2 }', {
      variables: { big: Number.MAX_VALUE },
    });
    expect(getStatus(result).code).toBe(resolveAtom('INVALID_INPUT'));
  });

  it.each([
    ['1 / 0', 'Division by zero'],
    ['1 % 0', 'Modulo by zero'],
    ['1 + "a"', 'Arithmetic requires number'],
    ['"a" + 1', 'Arithmetic requires number'],
    ['-"a"', 'Arithmetic requires number'],
    ['--"a"', 'Arithmetic requires number'],
    ['!1', 'requires boolean operand'],
    ['1 || true', 'requires boolean operand'],
    ['false || 1', 'requires boolean operand'],
    ['1 && true', 'requires boolean operand'],
    ['true && 1', 'requires boolean operand'],
    ['true > false', 'Cannot compare'],
    ['1 ? 2 ! 3', 'must be boolean'],
    ['1 -> ? 2 ! 3', 'requires boolean'],
    ['0 -> while (1) do { $ }', 'While loop condition must be boolean'],
    ['true -> while ($) do { 1 }', 'While loop condition must be boolean'],
    ['0 -> do { $ } while (1)', 'Do-while condition must be boolean'],
    ['assert 1', 'assert requires boolean condition'],
    ['1 -> error', 'error statement requires string message'],
  ])('lets the halt from %s escape', async (source, message) => {
    await expectHalt(() => run(`guard { ${source} }`), {
      code: 'RILL_R002',
      messagePattern: message,
    });
  });

  it.each(['false ? 1', 'assert true'])(
    'lets the unbound $ halt from %s escape',
    async (source) => {
      await expectHalt(() => run(`guard { ${source} }`), {
        code: 'RILL_R005',
      });
    }
  );
});
