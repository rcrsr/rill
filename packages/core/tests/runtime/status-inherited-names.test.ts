/** A status read of a name every host object inherits stays empty. */

import { describe, expect, it } from 'vitest';
import { run } from '../helpers/runtime.js';

describe('status reads of inherited object names', () => {
  it.each([
    'valueOf',
    'toString',
    'constructor',
    '__proto__',
    'hasOwnProperty',
  ])('reads the absent status field %s as empty', async (name) => {
    expect(await run(`1 => $n\n$n.!${name}`)).toBe('');
  });
});
