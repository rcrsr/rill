/** A host iterator written as a class, whose step fields read private state. */

import {
  anyTypeValue,
  callable,
  createRuntimeContext,
  execute,
  parse,
  type RillValue,
} from '@rcrsr/rill';
import { describe, expect, it } from 'vitest';

class Step {
  readonly #held: unknown;
  constructor(held: unknown) {
    this.#held = held;
  }
  get done(): boolean {
    return this.#held === undefined;
  }
  get value(): unknown {
    return this.#held;
  }
  get next(): RillValue {
    return callable(() => new Step(undefined) as unknown as RillValue);
  }
}

describe('a host class iterator step holding a value the walk converts', () => {
  it('keeps done, value, and next readable on the converted step', async () => {
    const ctx = createRuntimeContext({
      functions: {
        held: {
          returnType: anyTypeValue,
          params: [],
          fn: () => new Step(new Map([['a', 1]])) as unknown as RillValue,
        },
      },
    });
    const { result } = await execute(
      parse('held() -> seq({ $["a"] ?? $.^type.signature })'),
      ctx
    );
    expect(result).toEqual([1]);
  });
});
