import { describe, expect, it } from 'vitest';
import { runRules } from './run-rules.js';
import { captureBeforeBranch } from './capture-before-branch.js';
import { useDefaultOperator } from './use-default-operator.js';
import { complexCondition } from './complex-condition.js';
import { presenceOverNullGuard } from './presence-over-null-guard.js';
import { guardOverTryCatch } from './guard-over-try-catch.js';
import { makeConfig, toParseResult } from './test-support.js';

describe('CAPTURE_BEFORE_BRANCH', () => {
  it('fires when bare $ is referenced in both branches', () => {
    const source = '$x -> .contains("ok") ? "Success: {$}" ! "Failed: {$}"\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [
      captureBeforeBranch,
    ]);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      code: 'CAPTURE_BEFORE_BRANCH',
      severity: 'info',
      message:
        'Consider capturing value before conditional when used in multiple branches',
      fix: null,
    });
  });

  it('does not fire when only one branch references the piped value', () => {
    const source = '$x -> .contains("ok") ? "Success: {$}" ! "Failed"\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [
      captureBeforeBranch,
    ]);

    expect(result).toEqual([]);
  });

  it("does not fire when a branch's bare $ belongs to a nested closure scope", () => {
    const source =
      '$x -> .contains("ok") ? (list[1, 2] -> fan({ $ * 2 })) ! "Failed: {$}"\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [
      captureBeforeBranch,
    ]);

    expect(result).toEqual([]);
  });
});

describe('USE_DEFAULT_OPERATOR', () => {
  it('fires on the verbose .?field ? .field ! default pattern', () => {
    const source = '$dict.?field ? $dict.field ! "default"\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [useDefaultOperator]);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      code: 'USE_DEFAULT_OPERATOR',
      severity: 'info',
      message:
        'Use ?? for defaults instead of conditionals: $dict.field ?? "default"',
      fix: null,
    });
  });

  it('fires on a bracket probe guarding the same bracket read', () => {
    const source = '$d.?[$k] ? $d[$k] ! "x"\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [useDefaultOperator]);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ code: 'USE_DEFAULT_OPERATOR' });
  });

  it('does not fire on a bracket probe guarding a different bracket read', () => {
    const source = '$d.?[$k] ? $d[$j] ! "x"\n';
    const parsed = toParseResult(source);

    expect(
      runRules(parsed, source, makeConfig(), [useDefaultOperator])
    ).toEqual([]);
  });

  it('does not fire on a conditional without an existence check', () => {
    const source = '"hello" -> .contains("ell") ? "found" ! "not found"\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [useDefaultOperator]);

    expect(result).toEqual([]);
  });

  it('does not fire when the existence check condition has unrelated branches', () => {
    const source = '$dict.?field ? "found" ! "not found"\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [useDefaultOperator]);

    expect(result).toEqual([]);
  });

  it('does not fire when the branches reference a different field than the one checked', () => {
    const source = '$dict.?field ? $dict.other ! "default"\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [useDefaultOperator]);

    expect(result).toEqual([]);
  });

  it('does not fire when the branches reference a different variable than the one checked', () => {
    const source = '$dict.?field ? $other.field ! "default"\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [useDefaultOperator]);

    expect(result).toEqual([]);
  });

  it('fires on the negated existence check with matching branches swapped', () => {
    const source = '(!$dict.?field) ? "default" ! $dict.field\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [useDefaultOperator]);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ code: 'USE_DEFAULT_OPERATOR' });
  });

  it('does not fire when the existence check is type-qualified', () => {
    const source = '$dict.?field&string ? $dict.field ! "default"\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [useDefaultOperator]);

    expect(result).toEqual([]);
  });

  it('does not fire when the existence check variable also carries a ?? default', () => {
    const source = '($dict.?field ?? false) ? $dict.field ! "default"\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [useDefaultOperator]);

    expect(result).toEqual([]);
  });
});

describe('COMPLEX_CONDITION', () => {
  it('fires when the condition has 3+ boolean operators', () => {
    const source = '($a && $b && $c && $d) ? "y" ! "n"\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [complexCondition]);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      code: 'COMPLEX_CONDITION',
      severity: 'info',
      message:
        'Complex condition with multiple operators. Extract to named checks for clarity.',
      fix: null,
    });
  });

  it('does not fire on a simple two-operand condition', () => {
    const source = '($a && $b) ? "y" ! "n"\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [complexCondition]);

    expect(result).toEqual([]);
  });
});

describe('PRESENCE_OVER_NULL_GUARD', () => {
  it('fires on ($x == nil) ? fallback ! $x', () => {
    const source = '($x == nil) ? "none" ! $x\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [
      presenceOverNullGuard,
    ]);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      code: 'PRESENCE_OVER_NULL_GUARD',
      severity: 'info',
      message:
        'Nil-checking conditional. Prefer the default operator: $x ?? fallback.',
      fix: null,
    });
  });

  it('does not fire on a conditional without a nil comparison', () => {
    const source = '($x > 0) ? "pos" ! "nonpos"\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [
      presenceOverNullGuard,
    ]);

    expect(result).toEqual([]);
  });
});

describe('GUARD_OVER_TRY_CATCH', () => {
  it.each([
    '($x.!code == #TIMEOUT) ? "err" ! "ok"\n',
    '(#ok != $x.!code) ? "err" ! "ok"\n',
    '$x.!code.eq(#TIMEOUT) ? "err" ! "ok"\n',
    '($x.!code -> .ne(#ok)) ? "err" ! "ok"\n',
    '(($x.!code) == #TIMEOUT && $y) ? "err" ! "ok"\n',
  ])('fires when the condition compares .!code: %j', (source) => {
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [guardOverTryCatch]);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      code: 'GUARD_OVER_TRY_CATCH',
      severity: 'info',
      message:
        'Branching on .!code is manual try/catch. Wrap the fallible call in guard(on: #X) { ... }.',
      fix: null,
    });
  });

  it.each([
    '($x > 0) ? "pos" ! "nonpos"\n',
    '$x.! ? "err" ! "ok"\n',
    '$x.!message.empty ? "ok" ! "err"\n',
  ])('does not fire without a .!code comparison: %j', (source) => {
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [guardOverTryCatch]);

    expect(result).toEqual([]);
  });
});

describe('with all conditional-node rules on', () => {
  it('returns no findings for a clean script', () => {
    const source =
      '"hello" -> .contains("ell") ? "found" ! "not found"\n' +
      '($a && $b) ? "y" ! "n"\n' +
      '($x > 0) ? "pos" ! "nonpos"\n';
    const parsed = toParseResult(source);

    const result = runRules(parsed, source, makeConfig(), [
      captureBeforeBranch,
      useDefaultOperator,
      complexCondition,
      presenceOverNullGuard,
      guardOverTryCatch,
    ]);

    expect(result).toEqual([]);
  });
});
