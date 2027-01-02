/**
 * Runtime tests: trace-frame kind reflects real halt origin (issue #431
 * part 1).
 *
 * `closures.ts` appends exactly one enrichment trace frame at each call
 * boundary it wraps (host-fn dispatch, script-callable invocation,
 * type-method dispatch, fallback-method dispatch). Before this fix every
 * one of those frames was hardcoded to `kind: 'host'`, even when the
 * boundary being crossed was a script-defined closure body rather than a
 * host/extension function. These tests exercise both boundary shapes
 * through `execute()` and assert the resulting frame kinds differ.
 */

import { describe, expect, it } from 'vitest';
import {
  anyTypeValue,
  createRuntimeContext,
  execute,
  parse,
  getStatus,
  isInvalid,
} from '@rcrsr/rill';
import type { RillValue } from '@rcrsr/rill';
import { throwCatchableHostHalt } from '../../src/runtime/core/types/halt.js';
import { expectHalt, extractHaltInvalid } from '../helpers/halt.js';

async function run(src: string): Promise<unknown> {
  const ctx = createRuntimeContext({
    functions: {
      // Raises a catchable halt inside the async dispatch so the host-fn
      // boundary in invokeFnCallable intercepts it.
      hostFail: {
        params: [],
        returnType: anyTypeValue,
        fn: (): Promise<RillValue> =>
          new Promise<RillValue>(() => {
            throwCatchableHostHalt(
              { fn: 'hostFail', sourceId: 'test.rill' },
              'INVALID_INPUT',
              'host function failed'
            );
          }),
      },
    },
  });
  const { result } = await execute(parse(src), ctx);
  return result;
}

/** Runs `src`, asserts the halt escapes, and returns the halt's trace. */
async function escapedTrace(src: string) {
  let caught: unknown;
  try {
    await run(src);
  } catch (e) {
    caught = e;
  }
  const value = extractHaltInvalid(caught);
  expect(value).toBeDefined();
  return getStatus(value).trace;
}

describe('trace-frame kind reflects real halt origin', () => {
  it('a halt escaping a host-registered function dispatch appends a `host`-kind frame', async () => {
    // `hostFail()` halts catchable inside invokeFnCallable's
    // native-function dispatch (a genuine host boundary).
    const result = await run('guard { hostFail() }');
    expect(isInvalid(result as never)).toBe(true);
    const trace = getStatus(result as never).trace;
    const hostFrames = trace.filter((f) => f.kind === 'host');
    expect(hostFrames.length).toBeGreaterThanOrEqual(1);
    expect(trace.at(-1)!.kind).toBe('guard-caught');
  });

  it('a halt escaping a script-defined closure body does not append a second `host` frame at the call boundary', async () => {
    const src = `
      fn(x) { $x.bogus } => $f
      guard { $f(dict[a: 1]) }
    `;
    const trace = await escapedTrace(src);

    // Origin frame: the field read's own halt (host — a genuine
    // runtime-authored field-access failure, not a call boundary).
    expect(trace[0]!.kind).toBe('host');
    expect(trace[0]!.fn).toBe('evaluateVariableAsync');

    // The script-callable call boundary enriches with `access`, not
    // `host` — it is not a host/extension dispatch boundary.
    const callBoundaryFrame = trace.find(
      (f) => f.fn === 'invokeRegularScriptCallable'
    );
    expect(callBoundaryFrame).toBeDefined();
    expect(callBoundaryFrame!.kind).toBe('access');

    // A missing field escapes the outer guard, which appends no frame.
    expect(trace.some((f) => f.kind === 'guard-caught')).toBe(false);
  });

  it('the two boundary shapes produce different trace-frame kinds for their respective call-boundary frame', async () => {
    const hostResult = await run('guard { hostFail() }');
    const hostTrace = getStatus(hostResult as never).trace;
    expect(hostTrace.some((f) => f.kind === 'host')).toBe(true);

    const scriptSrc = `
      fn(x) { $x.bogus } => $f
      guard { $f(dict[a: 1]) }
    `;
    const scriptTrace = await escapedTrace(scriptSrc);
    const scriptBoundary = scriptTrace.find(
      (f) => f.fn === 'invokeRegularScriptCallable'
    );
    expect(scriptBoundary!.kind).not.toBe('host');
    expect(scriptBoundary!.kind).toBe('access');
  });
});

describe('trace-frame fn names the function that raised the halt', () => {
  it.each([
    [
      'a pipe-selection miss',
      'dict[a: 1] => $d\nguard { "z" -> $d }',
      'selectElement',
    ],
    [
      'a list pipe-selection miss',
      'list[1] => $l\nguard { 5 -> $l }',
      'selectElement',
    ],
    [
      'a hierarchical type mismatch',
      'dict[a: 1] => $d\nguard { list["a", "b"] -> $d }',
      'selectElement',
    ],
    [
      'a hierarchical miss',
      'dict[a: dict[b: 1]] => $d\nguard { list["a", "z"] -> $d }',
      'selectElement',
    ],
  ])('names the raising function for %s', async (_label, src, fn) => {
    const trace = await escapedTrace(src);
    expect(trace[0]!.fn).toBe(fn);
  });
});

describe('binding and annotation mistakes escape guard', () => {
  it('lets a spread into a zero-parameter function escape', async () => {
    await expectHalt(() => run('guard { hostFail(...tuple[1]) }'), {
      code: 'RILL_R001',
      messagePattern: 'Spread not supported for zero-parameter function',
    });
  });

  it.each([
    [
      'a dict spread key that matches no parameter',
      'fn(x) { $x } => $f\nguard { $f(...dict[y: 1]) }',
      'RILL_R001',
    ],
    [
      'a spread of a value that cannot be spread',
      'fn(x) { $x } => $f\nguard { $f(...5) }',
      'RILL_R001',
    ],
    [
      'a missing annotation on a function',
      'fn(x) { $x } => $f\nguard { $f.^missing }',
      'RILL_R008',
    ],
    [
      'an annotation read on a value that carries none',
      'guard { 5 -> .^missing }',
      'RILL_R003',
    ],
  ])('lets %s escape', async (_label, src, code) => {
    await expectHalt(() => run(src), { code });
  });
});
