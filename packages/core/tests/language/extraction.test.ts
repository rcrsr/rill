/* oxlint-disable vitest/no-standalone-expect -- tests are registered through rule(...).it, which the plugin does not recognise */
/**
 * Rill Runtime Tests: Extraction Operators
 * Tests for destruct<> (destructure), slice<> (slice), and enumerate() function
 */

import { describe, expect, it } from 'vitest';

import { expectHalt } from '../helpers/halt.js';
import { run, runWithContext } from '../helpers/runtime.js';
import { rule } from '../helpers/rule.js';

describe('Rill Runtime: Extraction Operators', () => {
  describe('Destructure destruct<>', () => {
    describe('Tuple destructuring', () => {
      it('extracts elements into variables', async () => {
        const { context } = await runWithContext(`
          list[1, 2, 3] -> destruct<$a, $b, $c>
        `);
        expect(context.variables.get('a')).toBe(1);
        expect(context.variables.get('b')).toBe(2);
        expect(context.variables.get('c')).toBe(3);
      });

      rule('destruct.result').it(
        'returns original input unchanged',
        async () => {
          const result = await run(`
          list[1, 2, 3] -> destruct<$a, $b, $c>
        `);
          expect(result).toEqual([1, 2, 3]);
        }
      );

      it('allows typed captures', async () => {
        // Mixed-type list [1, "hello", true] fails at construction (Phase 2 RILL-R002).
        // Verify typed captures using same-type lists per type separately.
        const { context: ca } = await runWithContext(
          `list[1, 2] -> destruct<$a:number, $b:number>`
        );
        expect(ca.variables.get('a')).toBe(1);
        expect(ca.variables.get('b')).toBe(2);
        const { context: cb } = await runWithContext(
          `list["x", "y"] -> destruct<$a:string, $b:string>`
        );
        expect(cb.variables.get('a')).toBe('x');
        expect(cb.variables.get('b')).toBe('y');
      });

      it('throws on type mismatch', async () => {
        await expect(
          run(`list[1, 2, 3] -> destruct<$a:string, $b, $c>`)
        ).rejects.toThrow(/type/i);
      });

      it('throws on length mismatch', async () => {
        await expect(run(`list[1, 2] -> destruct<$a, $b, $c>`)).rejects.toThrow(
          /3 elements.*2/
        );
      });
    });

    describe('Skip placeholder _', () => {
      rule('destruct.skip').it('skips elements with _', async () => {
        const { context } = await runWithContext(`
          list[1, 2, 3] -> destruct<$a, _, $c>
        `);
        expect(context.variables.get('a')).toBe(1);
        expect(context.variables.get('c')).toBe(3);
        expect(context.variables.has('_')).toBe(false);
      });

      it('skips multiple elements', async () => {
        const { context } = await runWithContext(`
          list[1, 2, 3, 4] -> destruct<_, $b, _, $d>
        `);
        expect(context.variables.get('b')).toBe(2);
        expect(context.variables.get('d')).toBe(4);
      });
    });

    describe('Dict destructuring', () => {
      rule('destruct.keyed-source').it('extracts by key', async () => {
        const { context } = await runWithContext(`
          dict[name: "Alice", age: 30] -> destruct<name: $n, age: $a>
        `);
        expect(context.variables.get('n')).toBe('Alice');
        expect(context.variables.get('a')).toBe(30);
      });

      it('throws on missing key', async () => {
        await expect(
          run(`dict[name: "Alice"] -> destruct<name: $n, missing: $m>`)
        ).rejects.toThrow(/missing/i);
      });

      it('allows typed captures for dict', async () => {
        const { context } = await runWithContext(`
          dict[count: 42] -> destruct<count: $c:number>
        `);
        expect(context.variables.get('c')).toBe(42);
      });
    });

    describe('Tuple and ordered sources', () => {
      rule('destruct.positional-source').it(
        'binds a tuple positionally',
        async () => {
          const { context } = await runWithContext(
            `tuple[1, 2] -> destruct<$a, $b>`
          );
          expect(context.variables.get('a')).toBe(1);
          expect(context.variables.get('b')).toBe(2);
        }
      );

      rule('destruct.keyed-source').it('binds an ordered by key', async () => {
        const { context } = await runWithContext(
          `ordered[a: 1, b: 2] -> destruct<a: $x, b: $y>`
        );
        expect(context.variables.get('x')).toBe(1);
        expect(context.variables.get('y')).toBe(2);
      });

      rule('destruct.positional-source').it(
        'rejects an iterator, naming the kind',
        async () => {
          const error = await run(`range(0, 2) -> destruct<$a, $b>`).catch(
            (e: unknown) => e as Error
          );
          expect(error).toMatchObject({ errorId: 'RILL-R002' });
          expect((error as Error).message).toContain('got iterator');
          expect((error as Error).message).not.toContain('object');
        }
      );

      rule('destruct.length').it(
        'names the tuple in a length mismatch',
        async () => {
          const error = await run(`tuple[1, 2] -> destruct<$a>`).catch(
            (e: unknown) => e as Error
          );
          expect(error).toMatchObject({ errorId: 'RILL-R002' });
          expect((error as Error).message).toContain('tuple has 2');
          expect((error as Error).message).not.toContain('object');
        }
      );
    });

    describe('Type errors', () => {
      it('throws when destructuring non-list as positional', async () => {
        await expect(run(`"hello" -> destruct<$a, $b>`)).rejects.toThrow(
          /list/i
        );
      });

      it('throws when destructuring non-dict as key pattern', async () => {
        await expect(run(`list[1, 2] -> destruct<key: $v>`)).rejects.toThrow(
          /dict/i
        );
      });
    });
  });

  describe('Slice slice<>', () => {
    describe('List slicing', () => {
      rule('slice.half-open').it('slices with start:stop', async () => {
        const result = await run(`list[1, 2, 3, 4, 5] -> slice<1:4>`);
        expect(result).toEqual([2, 3, 4]);
      });

      rule('slice.defaults').it(
        'slices from beginning with :stop',
        async () => {
          const result = await run(`list[1, 2, 3, 4, 5] -> slice<:3>`);
          expect(result).toEqual([1, 2, 3]);
        }
      );

      rule('slice.defaults').it('slices to end with start:', async () => {
        const result = await run(`list[1, 2, 3, 4, 5] -> slice<2:>`);
        expect(result).toEqual([3, 4, 5]);
      });

      it('supports step', async () => {
        const result = await run(`list[1, 2, 3, 4, 5] -> slice<::2>`);
        expect(result).toEqual([1, 3, 5]);
      });

      rule('slice.defaults').it('reverses with negative step', async () => {
        const result = await run(`list[1, 2, 3, 4, 5] -> slice<::-1>`);
        expect(result).toEqual([5, 4, 3, 2, 1]);
      });

      rule('slice.negative').it('supports negative indices', async () => {
        const result = await run(`list[1, 2, 3, 4, 5] -> slice<-3:-1>`);
        expect(result).toEqual([3, 4]);
      });

      it('supports trailing :: as start with empty stop and a step', async () => {
        const result = await run(`list[1, 2, 3, 4, 5] -> slice<1::2>`);
        expect(result).toEqual([2, 4]);
      });
    });

    describe('Tuple and ordered slicing', () => {
      rule('slice.sources').it(
        'slices a tuple with a negative step into a tuple',
        async () => {
          expect(await run(`tuple[0, 1, 2, 3] -> slice<::-2>`)).toMatchObject({
            __rill_tuple: true,
            entries: [3, 1],
          });
        }
      );

      rule('slice.sources').it(
        'rejects slicing an ordered, naming the kind',
        async () => {
          const error = await run(`ordered[a: 1] -> slice<0:1>`).catch(
            (e: unknown) => e as Error
          );
          expect(error).toMatchObject({ errorId: 'RILL-R002' });
          expect((error as Error).message).toContain('got ordered');
          expect((error as Error).message).not.toContain('object');
        }
      );
    });

    describe('Sibling slice forms remain unchanged', () => {
      it('parses start:stop:step', async () => {
        const result = await run(`list[1, 2, 3, 4, 5] -> slice<1:2:3>`);
        expect(result).toEqual([2]);
      });

      it('parses start: with no stop or step', async () => {
        const result = await run(`list[1, 2, 3, 4, 5] -> slice<1:>`);
        expect(result).toEqual([2, 3, 4, 5]);
      });

      it('parses start:stop with no step', async () => {
        const result = await run(`list[1, 2, 3, 4, 5] -> slice<1:2>`);
        expect(result).toEqual([2]);
      });

      it('parses leading ::step unchanged', async () => {
        const result = await run(`list[1, 2, 3, 4, 5] -> slice<::2>`);
        expect(result).toEqual([1, 3, 5]);
      });

      it('errors on slice<> with no separator', async () => {
        await expect(run(`list[1, 2, 3] -> slice<>`)).rejects.toThrow(
          /separator/i
        );
      });
    });

    describe('String slicing', () => {
      rule('slice.sources').it('slices strings', async () => {
        const result = await run(`"hello" -> slice<1:4>`);
        expect(result).toBe('ell');
      });

      it('reverses strings', async () => {
        const result = await run(`"hello" -> slice<::-1>`);
        expect(result).toBe('olleh');
      });
    });

    describe('Variable bounds', () => {
      it('uses variable as bound', async () => {
        const result = await run(`
          2 => $start
          4 => $end
          list[1, 2, 3, 4, 5] -> slice<$start:$end>
        `);
        expect(result).toEqual([3, 4]);
      });
    });

    describe('Grouped expression bounds', () => {
      it('uses grouped expression as start bound', async () => {
        const result = await run(`
          1 => $offset
          list[1, 2, 3, 4, 5] -> slice<($offset + 1):4>
        `);
        expect(result).toEqual([3, 4]);
      });

      it('uses grouped expression as stop bound', async () => {
        const result = await run(`
          2 => $len
          list[1, 2, 3, 4, 5] -> slice<1:($len + 2)>
        `);
        expect(result).toEqual([2, 3, 4]);
      });
    });

    describe('Edge cases', () => {
      rule('slice.empty-result').it(
        'returns empty for out-of-range',
        async () => {
          const result = await run(`list[1, 2, 3] -> slice<10:20>`);
          expect(result).toEqual([]);
        }
      );

      it('throws on zero step', async () => {
        await expect(run(`list[1, 2, 3] -> slice<::0>`)).rejects.toThrow(
          /zero/i
        );
      });

      rule('slice.step-zero').it(
        'zero step halt escapes guard with INVALID_INPUT code',
        async () => {
          await expectHalt(() => run('guard { list[1, 2, 3] -> slice<::0> }'), {
            code: 'INVALID_INPUT',
            messagePattern: 'Slice step cannot be zero',
          });
        }
      );

      it('throws on non-sliceable type', async () => {
        await expect(run(`42 -> slice<0:2>`)).rejects.toThrow(/list.*string/i);
      });
    });
  });

  describe('enumerate() function', () => {
    describe('List enumeration', () => {
      rule('enumerate.list').it('adds index to each element', async () => {
        const result = await run(`enumerate(list[10, 20, 30])`);
        expect(result).toEqual([
          { index: 0, value: 10 },
          { index: 1, value: 20 },
          { index: 2, value: 30 },
        ]);
      });

      rule('enumerate.list').it('handles empty list', async () => {
        const result = await run(`enumerate(list[])`);
        expect(result).toEqual([]);
      });

      rule('enumerate.list').it('preserves complex values', async () => {
        const result = await run(`enumerate(list[list[1, 2], list[3, 4]])`);
        expect(result).toEqual([
          { index: 0, value: [1, 2] },
          { index: 1, value: [3, 4] },
        ]);
      });
    });

    describe('Dict enumeration', () => {
      rule('enumerate.dict').it(
        'adds index and key to each entry',
        async () => {
          const result = await run(`enumerate(dict[b: 2, a: 1])`);
          // Keys sorted alphabetically
          expect(result).toEqual([
            { index: 0, key: 'a', value: 1 },
            { index: 1, key: 'b', value: 2 },
          ]);
        }
      );

      rule('enumerate.dict').it('handles empty dict', async () => {
        const result = await run(`enumerate(dict[])`);
        expect(result).toEqual([]);
      });
    });

    describe('Non-enumerable types', () => {
      it('halts with a type mismatch for a non-enumerable type', async () => {
        await expect(run(`enumerate("hello")`)).rejects.toThrow(/type/i);
      });
    });
  });

  describe('Content Equality', () => {
    describe('List equality', () => {
      it('compares lists by content', async () => {
        const result = await run(
          `list[1, 2, 3] -> .eq(list[1, 2, 3]) ? true ! false`
        );
        expect(result).toBe(true);
      });

      it('detects unequal lists', async () => {
        const result = await run(
          `list[1, 2, 3] -> .eq(list[1, 2, 4]) ? true ! false`
        );
        expect(result).toBe(false);
      });

      rule('equality.nested').it('compares nested lists', async () => {
        const result = await run(
          `list[list[1, 2], list[3, 4]] -> .eq(list[list[1, 2], list[3, 4]]) ? true ! false`
        );
        expect(result).toBe(true);
      });
    });

    describe('Dict equality', () => {
      rule('equality.keyed').it(
        'compares dicts by content (order-independent)',
        async () => {
          const result = await run(
            `dict[a: 1, b: 2] -> .eq(dict[b: 2, a: 1]) ? true ! false`
          );
          expect(result).toBe(true);
        }
      );

      it('detects unequal dicts', async () => {
        const result = await run(
          `dict[a: 1] -> .eq(dict[a: 2]) ? true ! false`
        );
        expect(result).toBe(false);
      });
    });

    describe('Comparison operators', () => {
      it('== uses deep equality', async () => {
        const result = await run(`(list[1, 2] == list[1, 2]) ? true ! false`);
        expect(result).toBe(true);
      });

      it('!= uses deep inequality', async () => {
        const result = await run(`(list[1, 2] != list[1, 3]) ? true ! false`);
        expect(result).toBe(true);
      });
    });
  });
});

describe('script mistakes in extraction and literals escape guard', () => {
  rule('halt.probe-rule').it.each([
    [
      'a positional destructure of the wrong length',
      'list[1] -> destruct<$a, $b>',
      'RILL_R002',
      'Destructure pattern has 2 elements',
    ],
    [
      'a fractional slice bound',
      'list[1, 2] -> slice<0.5:>',
      'INVALID_INPUT',
      'Slice start must be an integer',
    ],
    [
      'a dict spread of a number',
      'dict[...1]',
      'RILL_R002',
      'Spread in dict literal requires',
    ],
    [
      'a reserved method name as a dict key',
      'dict[keys: 1]',
      'RILL_R002',
      'Cannot use reserved method name',
    ],
    [
      'a positional destructure of a number',
      '1 -> destruct<$a>',
      'RILL_R002',
      'Positional destructure',
    ],
    [
      'a nested destructure of a number element',
      'list[1] -> destruct<destruct<$a>>',
      'RILL_R002',
      'Positional destructure',
    ],
    [
      'a key destructure element of the wrong type',
      'dict[a: 1] -> destruct<a: $x:string>',
      'TYPE_MISMATCH',
      'expected string',
    ],
    [
      'a non-number slice bound',
      'list[1, 2] -> slice<("a"):>',
      'RILL_R002',
      'Slice bound must be number',
    ],
    [
      'an empty multi-key list',
      'dict[list[]: 1]',
      'RILL_R002',
      'requires non-empty list',
    ],
    [
      'a non-string multi-key',
      'dict[list["a", 1]: 1]',
      'RILL_R002',
      'keys must be string',
    ],
    [
      'a non-string variable key',
      '1 => $k\n dict[$k: 1]',
      'RILL_R002',
      'Dict key must be string',
    ],
    [
      'a non-string computed key',
      'dict[(1 + 1): 1]',
      'RILL_R002',
      'Dict key evaluated to number',
    ],
    [
      'a reserved brand key',
      'dict["__type": 1]',
      'RILL_R002',
      'Cannot use reserved',
    ],
    [
      'a pass with no pipe value',
      'pass',
      'RILL_R005',
      "Variable '$' not defined",
    ],
  ])('does not recover %s', async (_name, source, code, messagePattern) => {
    await expectHalt(() => run(`guard { ${source} }`), {
      code,
      messagePattern,
    });
  });
});
