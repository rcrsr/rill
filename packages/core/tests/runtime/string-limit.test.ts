/**
 * An over-long string halts with a code whatever message the engine gives its
 * RangeError. The engine limit is stubbed with a message V8 does not produce.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { expectHalt } from '../helpers/halt.js';
import { run } from '../helpers/runtime.js';

const MARKER = 'string-limit-marker';

function stubUpperCase(message: string): void {
  vi.spyOn(String.prototype, 'toUpperCase').mockImplementation(function (
    this: string
  ) {
    if (String(this) === MARKER) throw new RangeError(message);
    return this.toLocaleUpperCase();
  });
}

function stubStringify(message: string): void {
  const original = JSON.stringify;
  vi.spyOn(JSON, 'stringify').mockImplementation((value: unknown) => {
    if (value === MARKER) throw new RangeError(message);
    return original(value);
  });
}

describe('a string past the maximum length', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('halts catchably for a non-V8 RangeError message', async () => {
    stubUpperCase('Out of memory');
    await expectHalt(() => run(`"${MARKER}" -> .upper`), {
      code: 'INVALID_INPUT',
      messagePattern: /upper: result is a string too large/,
    });
    expect(
      await run(`guard { "${MARKER}" -> .upper } => $r\n"{$r.!code}"`)
    ).toBe('#INVALID_INPUT');
  });

  it('halts json with its own message instead of the engine one', async () => {
    stubStringify('Out of memory');
    await expectHalt(() => run(`json("${MARKER}")`), {
      code: 'INVALID_INPUT',
      messagePattern: /json: result is a string too large/,
    });
  });

  it('leaves a call-stack overflow unchanged', async () => {
    stubUpperCase('Maximum call stack size exceeded');
    const error = await run(`"${MARKER}" -> .upper`).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RangeError);
  });
});
