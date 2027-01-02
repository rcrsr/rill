import { describe, expect, it } from 'vitest';
import { runRules } from './run-rules.js';
import { namingSnakeCase } from './naming.js';
import { loopAccumulator, preferDoWhile, useEach } from './loops.js';
import { unnecessaryAssertion } from './types-assertion.js';
import { streamPreIteration } from './stream-pre-iteration.js';
import { useDynamicIdentifier, useUntypedHostRef } from './use-expressions.js';
import { guardBare, retryTrivial, timeoutTrivial } from './guard-retry.js';
import { statusProbeNoField } from './status-probe-no-field.js';
import { makeConfig, toParseResult } from './test-support.js';

describe('NAMING_SNAKE_CASE', () => {
  it('fires on a camelCase captured variable', () => {
    const source = '5 => $userName\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [namingSnakeCase]);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      code: 'NAMING_SNAKE_CASE',
      severity: 'error',
      message:
        "Captured variable 'userName' should use snake_case (e.g., 'user_name')",
    });
    expect(result[0]?.fix).toMatchObject({
      description: "Rename 'userName' to 'user_name'",
      applicable: true,
    });
  });

  it('fires on a camelCase dict key with the foreign-key hint', () => {
    const source = 'dict[userName: "Alice"]\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [namingSnakeCase]);

    expect(result).toHaveLength(1);
    expect(result[0]?.message).toBe(
      "Dict key 'userName' should use snake_case (e.g., 'user_name'). For foreign API keys you don't own, use the quoted-key form: dict[\"userName\": ...]"
    );
  });

  it('does not fire on a snake_case captured variable', () => {
    const source = '5 => $user_name\n';
    const parsed = toParseResult(source);

    expect(runRules(parsed, source, makeConfig(), [namingSnakeCase])).toEqual(
      []
    );
  });

  it('does not fire on a quoted-string dict key', () => {
    const source = 'dict["userName": "Alice"]\n';
    const parsed = toParseResult(source);

    expect(runRules(parsed, source, makeConfig(), [namingSnakeCase])).toEqual(
      []
    );
  });
});

describe('LOOP_ACCUMULATOR', () => {
  it('fires when a loop-body capture is referenced in the condition', () => {
    const source = 'while ($x < 5) do { $ => $x\n$x + 1 }\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [loopAccumulator]);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      code: 'LOOP_ACCUMULATOR',
      severity: 'info',
      message:
        '$x captured in loop body but referenced in condition; loop body variables reset each iteration',
      fix: null,
    });
  });

  it('does not fire when the accumulator ($) is used instead', () => {
    const source = 'while ($ < 5) do { $ + 1 }\n';
    const parsed = toParseResult(source);

    expect(runRules(parsed, source, makeConfig(), [loopAccumulator])).toEqual(
      []
    );
  });

  it('fires when the loop-body capture is nested inside a host-call argument', () => {
    const source = 'while ($x < 5) do { log(1 => $x) }\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [loopAccumulator]);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      code: 'LOOP_ACCUMULATOR',
      message:
        '$x captured in loop body but referenced in condition; loop body variables reset each iteration',
    });
  });
});

describe('PREFER_DO_WHILE', () => {
  it('fires when a while-loop body opens with a host/closure call', () => {
    const source = 'while ($x < 5) do { attempt_operation() }\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [preferDoWhile]);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      code: 'PREFER_DO_WHILE',
      severity: 'info',
      message:
        'Consider do-while for retry patterns where body runs at least once: do { body } while (condition)',
      fix: null,
    });
  });

  it('does not fire for a while-loop body starting with a literal', () => {
    const source = 'while ($x < 5) do { $x + 1 }\n';
    const parsed = toParseResult(source);

    expect(runRules(parsed, source, makeConfig(), [preferDoWhile])).toEqual([]);
  });
});

describe('USE_EACH', () => {
  it('fires when the condition checks .len', () => {
    const source = 'while ($i < $items.len) do { $i + 1 }\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [useEach]);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      code: 'USE_EACH',
      severity: 'info',
      message:
        "Use 'seq' for collection iteration instead of while loops: collection -> seq({ body })",
      fix: null,
    });
  });

  it('fires when the condition probes .?len', () => {
    const source = 'while ($i < 3 && $items.?len) do { $i + 1 }\n';
    const parsed = toParseResult(source);

    expect(runRules(parsed, source, makeConfig(), [useEach])).toHaveLength(1);
  });

  it('fires when the body probes a bracket index with .?[i]', () => {
    const source = 'while ($i < 3) do { $items.?[$i] ? ($i + 1) ! $i }\n';
    const parsed = toParseResult(source);

    expect(runRules(parsed, source, makeConfig(), [useEach])).toHaveLength(1);
  });

  it('does not fire for a plain counter loop', () => {
    const source = 'while ($x < 5) do { $x + 1 }\n';
    const parsed = toParseResult(source);

    expect(runRules(parsed, source, makeConfig(), [useEach])).toEqual([]);
  });

  it('does not fire when a bracket access belongs to a nested collection-op body', () => {
    const source =
      'while ($x < 5) do { $items -> seq({ $list[0] })\n$x + 1 }\n';
    const parsed = toParseResult(source);

    expect(runRules(parsed, source, makeConfig(), [useEach])).toEqual([]);
  });

  it('does not fire when a .len check belongs to a nested collection-op body in the condition', () => {
    const source =
      'while (($items -> filter({ $.len > 0 })).empty) do { $x + 1 }\n';
    const parsed = toParseResult(source);

    expect(runRules(parsed, source, makeConfig(), [useEach])).toEqual([]);
  });
});

describe('UNNECESSARY_ASSERTION', () => {
  it('fires on a number literal asserted as its own type', () => {
    const source = '5:number\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [
      unnecessaryAssertion,
    ]);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      code: 'UNNECESSARY_ASSERTION',
      severity: 'info',
      message: 'Type assertion on number literal is unnecessary',
    });
    expect(result[0]?.fix).toMatchObject({
      description: 'Remove unnecessary type assertion',
      applicable: true,
      replacement: '',
    });
  });

  it('does not fire when the asserted type differs from the literal', () => {
    const source = '5:string\n';
    const parsed = toParseResult(source);

    expect(
      runRules(parsed, source, makeConfig(), [unnecessaryAssertion])
    ).toEqual([]);
  });
});

describe('STREAM_PRE_ITERATION', () => {
  it('fires when a stream is invoked before it is iterated', () => {
    const source = 'fn:stream() { yield } => $s\n$s()\n$s -> seq({ log($) })\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [streamPreIteration]);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      code: 'STREAM_PRE_ITERATION',
      severity: 'warning',
      fix: null,
    });
    expect(result[0]?.message).toMatch(
      /^Stream invoked before iteration; chunks consumed internally\. '\$s' at line \d+$/
    );
  });

  it('does not fire when the stream is iterated before it is invoked', () => {
    const source = 'fn:stream() { yield } => $s\n$s -> seq({ log($) })\n';
    const parsed = toParseResult(source);

    expect(
      runRules(parsed, source, makeConfig(), [streamPreIteration])
    ).toEqual([]);
  });
});

describe('USE_DYNAMIC_IDENTIFIER', () => {
  it('fires as error under strict checkerMode for a variable-form use<>', () => {
    const source = '"scheme:res" => $mod\nuse<$mod>\n';
    const parsed = toParseResult(source);

    const result = runRules(
      parsed,
      source,
      makeConfig({ checkerMode: 'strict' }),
      [useDynamicIdentifier]
    );

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      code: 'USE_DYNAMIC_IDENTIFIER',
      severity: 'error',
      message:
        'Dynamic use<> identifier (use<$mod>) is not recommended in strict mode; prefer static use<scheme:resource>',
      fix: null,
    });
  });

  it('fires as warning under permissive checkerMode for a variable-form use<>', () => {
    const source = '"scheme:res" => $mod\nuse<$mod>\n';
    const parsed = toParseResult(source);

    const result = runRules(
      parsed,
      source,
      makeConfig({ checkerMode: 'permissive' }),
      [useDynamicIdentifier]
    );

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      code: 'USE_DYNAMIC_IDENTIFIER',
      severity: 'warning',
      message:
        'Dynamic use<> identifier (use<$mod>) is not recommended in permissive mode; prefer static use<scheme:resource>',
    });
  });

  it('fires as warning with the permissive message when checkerMode is unset for a computed-label use<>', () => {
    const source = 'use<("host:greet")>\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [
      useDynamicIdentifier,
    ]);

    expect(result).toHaveLength(1);
    expect(result[0]?.severity).toBe('warning');
    expect(result[0]?.message).toContain('use<(expr)>');
    expect(result[0]?.message).toContain('permissive mode');
  });

  it('does not fire for a static-form use<>', () => {
    const source = 'use<scheme:resource>\n';
    const parsed = toParseResult(source);

    expect(
      runRules(parsed, source, makeConfig(), [useDynamicIdentifier])
    ).toEqual([]);
  });
});

describe('USE_UNTYPED_HOST_REF', () => {
  it('fires as error under strict checkerMode for an untyped host reference', () => {
    const source = 'use<host:my_fn>\n';
    const parsed = toParseResult(source);

    const result = runRules(
      parsed,
      source,
      makeConfig({ checkerMode: 'strict' }),
      [useUntypedHostRef]
    );

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      code: 'USE_UNTYPED_HOST_REF',
      severity: 'error',
      message:
        'use<host:my_fn> has no :type annotation in strict mode; add :TypeName to declare the resolved type',
      fix: null,
    });
  });

  it('fires as warning under permissive checkerMode for an untyped host reference', () => {
    const source = 'use<host:my_fn>\n';
    const parsed = toParseResult(source);

    const result = runRules(
      parsed,
      source,
      makeConfig({ checkerMode: 'permissive' }),
      [useUntypedHostRef]
    );

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      code: 'USE_UNTYPED_HOST_REF',
      severity: 'warning',
    });
  });

  it('fires as warning when checkerMode is unset for an untyped host reference', () => {
    const source = 'use<host:my_fn>\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [useUntypedHostRef]);

    expect(result).toHaveLength(1);
    expect(result[0]?.severity).toBe('warning');
  });

  it('does not fire when the host reference has a :type annotation', () => {
    const source = 'use<host:my_fn>:string\n';
    const parsed = toParseResult(source);

    expect(runRules(parsed, source, makeConfig(), [useUntypedHostRef])).toEqual(
      []
    );
  });
});

describe('GUARD_BARE', () => {
  it('fires on a guard block with no on-codes', () => {
    const source = 'guard { fetch_data() }\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [guardBare]);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      code: 'GUARD_BARE',
      severity: 'info',
      message:
        'Bare guard catches every catchable halt. Prefer guard(on: list[#X, ...]) to make recoverability explicit.',
      fix: null,
    });
  });

  it('does not fire for the single-atom on form', () => {
    const source = 'guard(on: #TIMEOUT) { fetch_data() }\n';
    const parsed = toParseResult(source);

    expect(runRules(parsed, source, makeConfig(), [guardBare])).toEqual([]);
  });

  it('does not fire when the options are spread in', () => {
    const source = 'guard(...$policy) { fetch_data() }\n';
    const parsed = toParseResult(source);

    expect(runRules(parsed, source, makeConfig(), [guardBare])).toEqual([]);
  });

  it('does not fire when the guard declares on-codes', () => {
    const source = 'guard(on: list[#TIMEOUT]) { fetch_data() }\n';
    const parsed = toParseResult(source);

    expect(runRules(parsed, source, makeConfig(), [guardBare])).toEqual([]);
  });
});

describe('RETRY_TRIVIAL', () => {
  it('fires when retry(attempts: 1) has no effect', () => {
    const source = 'retry(attempts: 1) { fetch_data() }\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [retryTrivial]);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      code: 'RETRY_TRIVIAL',
      severity: 'warning',
      message:
        'retry(attempts: 1) has no effect; remove the wrapper or raise the attempt count.',
      fix: null,
    });
  });

  it('does not fire when the attempt count is greater than 1', () => {
    const source = 'retry(attempts: 3) { fetch_data() }\n';
    const parsed = toParseResult(source);

    expect(runRules(parsed, source, makeConfig(), [retryTrivial])).toEqual([]);
  });
});

describe('TIMEOUT_TRIVIAL', () => {
  it('fires on timeout() with no limit', () => {
    const source = 'timeout() { fetch_data() }\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [timeoutTrivial]);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      code: 'TIMEOUT_TRIVIAL',
      severity: 'warning',
      message: 'timeout() has no effect; remove the wrapper or add a limit.',
      fix: null,
    });
  });

  it.each([
    'timeout(total: duration("1y")) { fetch_data() }',
    'timeout(idle: duration("1y")) { fetch_data() }',
    'timeout(total: duration("2y"), idle: duration("1y")) { fetch_data() }',
  ])('does not fire when a limit is set: %s', (line) => {
    const source = `${line}\n`;
    const parsed = toParseResult(source);

    expect(runRules(parsed, source, makeConfig(), [timeoutTrivial])).toEqual(
      []
    );
  });
});

describe('STATUS_PROBE_NO_FIELD', () => {
  it('fires on a bare .! probe', () => {
    const source = '$x.!\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [statusProbeNoField]);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      code: 'STATUS_PROBE_NO_FIELD',
      severity: 'info',
      message:
        'Bare .! only yields a boolean invalid-test. Project a field with .!code, .!message, or .!provider to read the status record.',
      fix: null,
    });
  });

  it('does not fire when a field is projected', () => {
    const source = '$x.!code\n';
    const parsed = toParseResult(source);

    expect(
      runRules(parsed, source, makeConfig(), [statusProbeNoField])
    ).toEqual([]);
  });
});

describe('with all rules from this task on', () => {
  it('emits zero diagnostics on a clean, idiomatic script', () => {
    const source =
      '5 => $user_name\n' +
      'dict[user_name: "Alice"]\n' +
      'while ($ < 5) do { $ + 1 }\n' +
      'use<scheme:resource>\n' +
      'use<host:my_fn>:string\n' +
      'guard(on: list[#TIMEOUT]) { fetch_data() }\n' +
      'retry(attempts: 3) { fetch_data() }\n' +
      '#TIMEOUT\n' +
      '$x.!code\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [
      namingSnakeCase,
      loopAccumulator,
      preferDoWhile,
      useEach,
      unnecessaryAssertion,
      streamPreIteration,
      useDynamicIdentifier,
      useUntypedHostRef,
      guardBare,
      retryTrivial,
      statusProbeNoField,
    ]);

    expect(result).toEqual([]);
  });
});
