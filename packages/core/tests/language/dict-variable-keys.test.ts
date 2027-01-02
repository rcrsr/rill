/* oxlint-disable vitest/no-standalone-expect -- tests are registered through rule(...).it, which the plugin does not recognise */
import { describe, it, expect } from 'vitest';
import { parse } from '@rcrsr/rill';
import type {
  DictEntryNode,
  DictKeyVariable,
  DictKeyComputed,
  RillValue,
  StatementNode,
} from '@rcrsr/rill';
import { run } from '../helpers/runtime.js';
import { expectHalt } from '../helpers/halt.js';
import { rule } from '../helpers/rule.js';

describe('Dict Variable and Computed Keys - Parser (Task 1.3)', () => {
  describe('Variable keys', () => {
    it('parses variable key syntax in dict context', () => {
      // Start with static key to establish dict context
      const source = 'dict[static: 0, $key: "value"]';
      const ast = parse(source);

      expect(ast.type).toBe('Script');
      const stmt = ast.statements[0]! as StatementNode;
      const pipeChain = stmt.expression!;
      const expr = (pipeChain as any).head.primary;
      expect(expr.type).toBe('Dict');

      if (expr.type === 'Dict') {
        const entry = expr.entries[1] as DictEntryNode;
        expect(entry.type).toBe('DictEntry');

        const key = entry.key as DictKeyVariable;
        expect(key.kind).toBe('variable');
        expect(key.variableName).toBe('key');
      }
    });

    it('throws when $ is not followed by identifier in dict context', () => {
      const source = 'dict[static: 0, $: "value"]';

      try {
        parse(source);
        expect.fail('Should have thrown ParseError');
      } catch (err: any) {
        expect((err as Error).message).toContain(
          'Expected variable name after $'
        );
      }
    });
  });

  describe('Computed keys', () => {
    it('parses computed key syntax in dict context', () => {
      // Start with static key to establish dict context
      const source = 'dict[static: 0, ($x -> .upper): "value"]';
      const ast = parse(source);

      expect(ast.type).toBe('Script');
      const stmt = ast.statements[0]! as StatementNode;
      const pipeChain = stmt.expression!;
      const expr = (pipeChain as any).head.primary;
      expect(expr.type).toBe('Dict');

      if (expr.type === 'Dict') {
        const entry = expr.entries[1] as DictEntryNode;
        expect(entry.type).toBe('DictEntry');

        const key = entry.key as DictKeyComputed;
        expect(key.kind).toBe('computed');
        expect(key.expression).toBeDefined();
        expect(key.expression.type).toBe('PipeChain');
      }
    });

    it('throws when computed key missing closing paren in dict context', () => {
      const source = 'dict[static: 0, ($x, "value"]';

      try {
        parse(source);
        expect.fail('Should have thrown ParseError');
      } catch (err: any) {
        expect((err as Error).message).toContain(
          'Expected ) after computed key expression'
        );
      }
    });
  });

  describe('Mixed dict entries', () => {
    it('parses dict with static, variable, and computed keys', () => {
      const source = 'dict[a: 1, $varKey: 2, ($computed): 3]';
      const ast = parse(source);

      expect(ast.type).toBe('Script');
      const stmt = ast.statements[0]! as StatementNode;
      const pipeChain = stmt.expression!;
      const expr = (pipeChain as any).head.primary;
      expect(expr.type).toBe('Dict');

      if (expr.type === 'Dict') {
        expect(expr.entries.length).toBe(3);

        // First entry: static key
        const entry1 = expr.entries[0] as DictEntryNode;
        expect(entry1.key).toBe('a');

        // Second entry: variable key
        const entry2 = expr.entries[1] as DictEntryNode;
        const key2 = entry2.key as DictKeyVariable;
        expect(key2.kind).toBe('variable');
        expect(key2.variableName).toBe('varKey');

        // Third entry: computed key
        const entry3 = expr.entries[2] as DictEntryNode;
        const key3 = entry3.key as DictKeyComputed;
        expect(key3.kind).toBe('computed');
      }
    });
  });

  describe('Segment spans', () => {
    it('variable key span covers exactly the $ token through the variable name', () => {
      const source = 'dict[static: 0, $key: "value"]';
      const ast = parse(source);

      const stmt = ast.statements[0]! as StatementNode;
      const pipeChain = stmt.expression!;
      const expr = (pipeChain as any).head.primary;
      expect(expr.type).toBe('Dict');

      const entry = expr.entries[1] as DictEntryNode;
      const key = entry.key as DictKeyVariable;
      expect(key.kind).toBe('variable');

      const spanText = source.slice(key.span.start.offset, key.span.end.offset);
      expect(spanText).toBe('$key');
    });

    it('computed key span covers exactly the opening paren through the closing paren', () => {
      const source = 'dict[static: 0, ($x -> .upper): "value"]';
      const ast = parse(source);

      const stmt = ast.statements[0]! as StatementNode;
      const pipeChain = stmt.expression!;
      const expr = (pipeChain as any).head.primary;
      expect(expr.type).toBe('Dict');

      const entry = expr.entries[1] as DictEntryNode;
      const key = entry.key as DictKeyComputed;
      expect(key.kind).toBe('computed');

      const spanText = source.slice(key.span.start.offset, key.span.end.offset);
      expect(spanText).toBe('($x -> .upper)');
    });

    it('every variable and computed dict-key segment carries a non-empty bounded span', () => {
      const source =
        'dict[static: 0, $shortKey: 1, ($x -> .upper -> .trim): 2]';
      const ast = parse(source);

      const stmt = ast.statements[0]! as StatementNode;
      const pipeChain = stmt.expression!;
      const expr = (pipeChain as any).head.primary;
      expect(expr.type).toBe('Dict');

      const variableEntry = expr.entries[1] as DictEntryNode;
      const variableKey = variableEntry.key as DictKeyVariable;
      expect(variableKey.span.start.offset).toBeLessThan(
        variableKey.span.end.offset
      );
      expect(
        source.slice(variableKey.span.start.offset, variableKey.span.end.offset)
      ).toBe('$shortKey');

      const computedEntry = expr.entries[2] as DictEntryNode;
      const computedKey = computedEntry.key as DictKeyComputed;
      expect(computedKey.span.start.offset).toBeLessThan(
        computedKey.span.end.offset
      );
      expect(
        source.slice(computedKey.span.start.offset, computedKey.span.end.offset)
      ).toBe('($x -> .upper -> .trim)');
    });
  });

  describe('Error Cases', () => {
    // EC-1: $ without identifier
    it('throws when $ has space after it instead of identifier', () => {
      const source = 'dict[static: 0, $ : 1]';

      try {
        parse(source);
        expect.fail('Should have thrown ParseError');
      } catch (err: any) {
        expect((err as Error).message).toContain(
          'Expected variable name after $'
        );
      }
    });

    // EC-2: Unclosed computed key
    it('throws when computed key missing closing paren', () => {
      const source = 'dict[static: 0, ($expr, "value"]';

      try {
        parse(source);
        expect.fail('Should have thrown ParseError');
      } catch (err: any) {
        expect((err as Error).message).toContain(
          'Expected ) after computed key expression'
        );
      }
    });

    // EC-3: Invalid token at key position
    it('throws when dict key is invalid token', () => {
      const source = 'dict[static: 0, @ : 1]';

      try {
        parse(source);
        expect.fail('Should have thrown ParseError');
      } catch (err: any) {
        expect((err as Error).message).toContain(
          'Dict key must be identifier, string, number, boolean, variable, or expression'
        );
      }
    });
  });
});

describe('Dict Variable and Computed Keys - Runtime (Task 2.5)', () => {
  describe('Success Cases', () => {
    describe('Variable Keys', () => {
      it('resolves variable key to create dict entry (AC-1)', async () => {
        // AC-1: "done" => $k then [$k: 1] produces dict {done: 1}
        // Note: Static key first required to establish dict context
        const code = `
          "done" => $k
          dict[_static: 0, $k: 1]
        `;
        const result = await run(code);
        expect(result).toHaveProperty('done', 1);
      });

      it('creates dict with multiple variable keys', async () => {
        const code = `
          "name" => $k1
          "age" => $k2
          dict[_static: 0, $k1: "alice", $k2: 30]
        `;
        const result = await run(code);
        expect(result).toHaveProperty('name', 'alice');
        expect(result).toHaveProperty('age', 30);
      });

      it('creates dict with mixed static and variable keys', async () => {
        const code = `
          "dynamic" => $key
          dict[static: 1, $key: 2, another: 3]
        `;
        expect(await run(code)).toEqual({
          static: 1,
          dynamic: 2,
          another: 3,
        });
      });

      it('resolves string from number variable as dict key', async () => {
        const code = `
          "42" => $numKey
          dict[_static: 0, $numKey: "numeric-key"]
        `;
        const result = await run(code);
        expect(result).toHaveProperty('42', 'numeric-key');
      });
    });

    describe('Computed Keys', () => {
      it('evaluates computed expression to create dict entry (AC-2)', async () => {
        // AC-2: [("a" -> .upper): 2] produces dict {A: 2}
        // Note: Static key first required to establish dict context
        const code = `dict[_static: 0, ("a" -> .upper): 2]`;
        const result = await run(code);
        expect(result).toHaveProperty('A', 2);
      });

      it('creates dict with computed key from arithmetic converted to string', async () => {
        const code = `
          2 => $base
          dict[_static: 0, (($base + 3) -> string): "computed"]
        `;
        const result = await run(code);
        expect(result).toHaveProperty('5', 'computed');
      });

      it('creates dict with computed key from conditional', async () => {
        const code = `
          true => $flag
          dict[_static: 0, ($flag ? "yes" ! "no"): "value"]
        `;
        const result = await run(code);
        expect(result).toHaveProperty('yes', 'value');
      });

      it('creates dict with multiple computed keys', async () => {
        const code = `
          dict[_static: 0, ("a" -> .upper): 1, ("b" -> .upper): 2]
        `;
        const result = await run(code);
        expect(result).toHaveProperty('A', 1);
        expect(result).toHaveProperty('B', 2);
      });

      it('creates dict mixing static, variable, and computed keys', async () => {
        const code = `
          "var" => $k
          dict[static: 1, $k: 2, ("comp" -> .upper): 3]
        `;
        expect(await run(code)).toEqual({ static: 1, var: 2, COMP: 3 });
      });
    });

    describe('Complex Expressions', () => {
      it('uses computed key with method chain', async () => {
        const code = `
          "  key  " => $raw
          dict[_static: 0, ($raw -> .trim -> .upper): "cleaned"]
        `;
        const result = await run(code);
        expect(result).toHaveProperty('KEY', 'cleaned');
      });

      it('nests dicts with dynamic keys', async () => {
        const code = `
          "outer" => $k1
          "inner" => $k2
          dict[_static: 0, $k1: dict[_nested: 0, $k2: "nested"]]
        `;
        const result = await run(code);
        expect(result).toHaveProperty('outer');
        expect((result as Record<string, RillValue>)['outer']).toHaveProperty(
          'inner',
          'nested'
        );
      });

      it('uses variable key in value position', async () => {
        const code = `
          "value" => $v
          "key" => $k
          dict[_static: 0, $k: $v]
        `;
        const result = await run(code);
        expect(result).toHaveProperty('key', 'value');
      });
    });
  });

  describe('Error Cases', () => {
    describe('Undefined Variable Key', () => {
      it('throws RUNTIME_UNDEFINED_VARIABLE when variable key does not exist (AC-6, EC-6)', async () => {
        // AC-6: [$undefined: 1] throws RUNTIME_UNDEFINED_VARIABLE
        // EC-6: Variable '{name}' is undefined
        try {
          await run('dict[_static: 0, $undefined: 1]');
          expect.fail('Should have thrown');
        } catch (err) {
          expect(err).toHaveProperty('errorId', 'RILL-R005');
          expect((err as Error).message).toMatch(
            /Variable 'undefined' is undefined/i
          );
        }
      });
    });

    describe('Variable Key Non-String', () => {
      it('throws RUNTIME_TYPE_ERROR when variable key is number (AC-7, EC-7)', async () => {
        // AC-7: 42 => $n then [$n: 1] throws RUNTIME_TYPE_ERROR
        // EC-7: "Dict key must be string, got number"
        await expectHalt(
          () =>
            run(`
            42 => $n
            dict[_static: 0, $n: 1]
          `),
          {
            code: 'RILL_R002',
            hostErrorId: 'RILL-R002',
            messagePattern: /Dict key must be string, got number/i,
          }
        );
      });

      it('throws RUNTIME_TYPE_ERROR when variable key is boolean (EC-7)', async () => {
        // EC-7: Dict key must be string, got {type}
        await expectHalt(
          () =>
            run(`
            true => $bool
            dict[_static: 0, $bool: 1]
          `),
          {
            code: 'RILL_R002',
            hostErrorId: 'RILL-R002',
            messagePattern: /Dict key must be string, got bool/i,
          }
        );
      });

      it('throws RUNTIME_TYPE_ERROR when variable key is list (EC-7)', async () => {
        // EC-7: Dict key must be string, got {type}
        await expectHalt(
          () =>
            run(`
            list[1, 2, 3] => $list
            dict[_static: 0, $list: 1]
          `),
          {
            code: 'RILL_R002',
            hostErrorId: 'RILL-R002',
            messagePattern: /Dict key must be string, got list/i,
          }
        );
      });

      it('throws RUNTIME_TYPE_ERROR when variable key is dict (EC-7)', async () => {
        // EC-7: Dict key must be string, got {type}
        await expectHalt(
          () =>
            run(`
            dict[a: 1] => $dict
            dict[_static: 0, $dict: 1]
          `),
          {
            code: 'RILL_R002',
            hostErrorId: 'RILL-R002',
            messagePattern: /Dict key must be string, got dict/i,
          }
        );
      });
    });

    describe('Computed Key Non-String', () => {
      it('throws RUNTIME_TYPE_ERROR when computed key evaluates to number (AC-8, EC-8)', async () => {
        // AC-8: [(42): 1] throws RUNTIME_TYPE_ERROR
        // EC-8: "Dict key evaluated to number, expected string"
        await expectHalt(() => run('dict[_static: 0, (42): 1]'), {
          code: 'RILL_R002',
          hostErrorId: 'RILL-R002',
          messagePattern: /Dict key evaluated to number, expected string/,
        });
      });

      it('throws RUNTIME_TYPE_ERROR when computed key evaluates to boolean (EC-8)', async () => {
        // EC-8: Dict key evaluated to {type}, expected string
        await expectHalt(() => run('dict[_static: 0, (true): 1]'), {
          code: 'RILL_R002',
          hostErrorId: 'RILL-R002',
          messagePattern: /Dict key evaluated to bool, expected string/,
        });
      });

      it('throws RUNTIME_TYPE_ERROR when computed key evaluates to list (EC-8)', async () => {
        // EC-8: Dict key evaluated to {type}, expected string
        await expectHalt(() => run('dict[_static: 0, (list[1, 2]): 1]'), {
          code: 'RILL_R002',
          hostErrorId: 'RILL-R002',
          messagePattern: /Dict key evaluated to list, expected string/,
        });
      });

      it('throws RUNTIME_TYPE_ERROR for computed arithmetic without .str conversion (EC-8)', async () => {
        // EC-8: Dict key evaluated to {type}, expected string
        await expectHalt(
          () =>
            run(`
            2 => $base
            dict[_static: 0, ($base + 3): "value"]
          `),
          {
            code: 'RILL_R002',
            hostErrorId: 'RILL-R002',
            messagePattern: /Dict key evaluated to number, expected string/,
          }
        );
      });
    });
  });

  describe('Boundary Conditions', () => {
    describe('Empty and Whitespace Keys', () => {
      it('creates dict with empty string key (AC-12)', async () => {
        // AC-12: "" => $k then [$k: 1] produces dict {"": 1}
        const code = `
          "" => $k
          dict[_static: 0, $k: 1]
        `;
        const result = await run(code);
        expect(result).toHaveProperty('', 1);
      });

      it('creates dict with whitespace key (AC-13)', async () => {
        // AC-13: " " => $k then [$k: 1] produces dict {" ": 1}
        const code = `
          " " => $k
          dict[_static: 0, $k: 1]
        `;
        const result = await run(code);
        expect(result).toHaveProperty(' ', 1);
      });

      it('creates dict with multiple whitespace key', async () => {
        const code = `
          "   " => $k
          dict[_static: 0, $k: 1]
        `;
        const result = await run(code);
        expect(result).toHaveProperty('   ', 1);
      });
    });

    describe('Key Collision', () => {
      it('uses last-write-wins when static key and dynamic key collide (AC-14)', async () => {
        // AC-14: [a: 1, $key: 2] where $key = "a" should produce {a: 2}
        const code = `
          "a" => $key
          dict[a: 1, $key: 2]
        `;
        const result = await run(code);
        expect(result).toEqual({ a: 2 });
      });

      it('uses last-write-wins when dynamic key precedes static key', async () => {
        const code = `
          "a" => $key
          dict[_static: 0, $key: 1, a: 2]
        `;
        const result = await run(code);
        expect(result).toHaveProperty('a', 2);
        expect(result).toHaveProperty('_static', 0);
      });

      it('uses last-write-wins when computed key and static key collide', async () => {
        const code = `
          dict[a: 1, ("a"): 2]
        `;
        const result = await run(code);
        expect(result).toEqual({ a: 2 });
      });

      it('uses last-write-wins when multiple variable keys collide', async () => {
        const code = `
          "key" => $k1
          "key" => $k2
          dict[_static: 0, $k1: 1, $k2: 2]
        `;
        const result = await run(code);
        expect(result).toHaveProperty('key', 2);
      });

      it('uses last-write-wins when computed and variable keys collide', async () => {
        const code = `
          "a" => $key
          dict[_static: 0, $key: 1, ("a"): 2]
        `;
        const result = await run(code);
        expect(result).toHaveProperty('a', 2);
      });
    });
  });
});

describe('Dynamic field access on dicts with number-spelled keys', () => {
  const { it: ruleIt } = rule('dict.key-string', 'selection.key-type');

  describe('Variable key ($d.$k)', () => {
    ruleIt('resolves the string spelling of a number key', async () => {
      const code = `
        dict[1: "one"] => $d
        "1" => $k
        $d.$k
      `;
      expect(await run(code)).toBe('one');
    });

    ruleIt('resolves the string spelling of a boolean key', async () => {
      const code = `
        dict[true: "t"] => $b
        "true" => $kb
        $b.$kb
      `;
      expect(await run(code)).toBe('t');
    });

    ruleIt('halts #TYPE_MISMATCH for a number variable', async () => {
      const code = `
        dict[1: "one"] => $d
        1 => $k
        $d.$k
      `;
      await expectHalt(() => run(code), {
        code: 'TYPE_MISMATCH',
        messagePattern: /Dict key must be string, got number/,
      });
    });

    ruleIt(
      'existence check reports true for a present string spelling',
      async () => {
        const code = `
        dict[1: "one"] => $d
        "1" => $k
        $d.?$k
      `;
        expect(await run(code)).toBe(true);
      }
    );

    it('keeps number-key list indexing unchanged', async () => {
      const code = `
        list[9, 8] => $l
        1 => $i
        $l.$i
      `;
      expect(await run(code)).toBe(8);
    });

    it('halts with the missing-key error when the key is absent', async () => {
      const code = `
        dict[1: "one"] => $d
        "2" => $k
        $d.$k
      `;
      try {
        await run(code);
        expect.fail('Should have thrown');
      } catch (err) {
        expect(err).toHaveProperty('errorId', 'RILL-R009');
        expect((err as Error).message).toMatch(/Undefined dict key: 2/i);
      }
    });

    it('escapes guard when the key is absent', async () => {
      const code = `
        dict[1: "one"] => $d
        "2" => $k
        guard { $d.$k }
      `;
      await expectHalt(() => run(code), {
        code: 'RILL_R009',
        messagePattern: 'Undefined dict key: 2',
      });
    });
  });

  describe('Computed key ($d[expr])', () => {
    ruleIt('resolves the string spelling of a number key', async () => {
      const code = `
        dict[1: "one"] => $d
        $d["1"]
      `;
      expect(await run(code)).toBe('one');
    });

    ruleIt('halts #TYPE_MISMATCH for a number selector', async () => {
      await expectHalt(() => run('dict[1: "one"] => $d\n$d[1]'), {
        code: 'TYPE_MISMATCH',
        messagePattern: /Dict key must be string, got number/,
      });
    });

    ruleIt('halts #TYPE_MISMATCH for a boolean selector', async () => {
      await expectHalt(() => run('dict[true: "t"] => $b\n$b[true]'), {
        code: 'TYPE_MISMATCH',
        messagePattern: /Dict key must be string, got bool/,
      });
    });

    it('halts with the missing-key error when the key is absent', async () => {
      const code = `
        dict[1: "one"] => $d
        $d["2"]
      `;
      try {
        await run(code);
        expect.fail('Should have thrown');
      } catch (err) {
        expect(err).toHaveProperty('errorId', 'RILL-R009');
        expect((err as Error).message).toMatch(/Undefined dict key: 2/i);
      }
    });

    it('escapes guard when the key is absent', async () => {
      const code = `
        dict[1: "one"] => $d
        guard { $d["2"] }
      `;
      await expectHalt(() => run(code), {
        code: 'RILL_R009',
        messagePattern: 'Undefined dict key: 2',
      });
    });
  });

  describe('Bracket access parity ($d[$k])', () => {
    ruleIt(
      'matches the dynamic-key result for the same dict and key',
      async () => {
        const code = `
        dict[1: "one"] => $d
        "1" => $k
        $d[$k]
      `;
        expect(await run(code)).toBe('one');
      }
    );
  });
});

describe('Ordered literal variable and computed keys', () => {
  it('halts when a list variable is used as an ordered key', async () => {
    await expectHalt(
      () =>
        run(`
            list[1, 2] => $k
            ordered[$k: 1]
          `),
      {
        code: 'RILL_R002',
        hostErrorId: 'RILL-R002',
        messagePattern: /Dict key must be string, got list/,
      }
    );
  });

  it('halts when a dict variable is used as an ordered key', async () => {
    await expectHalt(
      () =>
        run(`
            dict[a: 1] => $k
            ordered[$k: 1]
          `),
      {
        code: 'RILL_R002',
        hostErrorId: 'RILL-R002',
        messagePattern: /Dict key must be string, got dict/,
      }
    );
  });

  it('halts when a number variable is used as an ordered key', async () => {
    await expectHalt(
      () =>
        run(`
            42 => $n
            ordered[$n: 1]
          `),
      {
        code: 'RILL_R002',
        hostErrorId: 'RILL-R002',
        messagePattern: /Dict key must be string, got number/,
      }
    );
  });

  it('halts when a computed ordered key evaluates to a list', async () => {
    await expectHalt(
      () =>
        run(`
            ordered[(list[1, 2]): 1]
          `),
      {
        code: 'RILL_R002',
        hostErrorId: 'RILL-R002',
        messagePattern: /Dict key evaluated to list, expected string/,
      }
    );
  });

  it('halts when a computed ordered key evaluates to a number', async () => {
    await expectHalt(
      () =>
        run(`
            ordered[(42): 1]
          `),
      {
        code: 'RILL_R002',
        hostErrorId: 'RILL-R002',
        messagePattern: /Dict key evaluated to number, expected string/,
      }
    );
  });

  it('accepts string variable and computed ordered keys', async () => {
    const code = `
      "a" => $k
      ordered[$k: 1, ("b"): 2] -> .keys
    `;
    expect(await run(code)).toEqual(['a', 'b']);
  });

  it('expands a list of string keys in an ordered literal', async () => {
    expect(await run('ordered[list["a", "b"]: 1] -> .keys')).toEqual([
      'a',
      'b',
    ]);
  });

  it('halts when a multi-key list holds a reserved method name', async () => {
    await expectHalt(() => run('ordered[list["len"]: 1]'), {
      code: 'RILL_R002',
      hostErrorId: 'RILL-R002',
      messagePattern: /reserved method name/i,
    });
  });

  it('stores a __proto__ key from a multi-key list as an own key', async () => {
    expect(await run('ordered[list["__proto__", "a"]: 1] -> .keys')).toEqual([
      '__proto__',
      'a',
    ]);
  });

  it('collapses repeated string keys in a multi-key list', async () => {
    expect(await run('ordered[list["1", "1"]: 9] -> .keys')).toEqual(['1']);
    expect(await run('ordered[list["1", "1"]: 9] -> .len')).toBe(1);
  });

  it('keeps the last value when a string variable key collides with a number key', async () => {
    const code = `
      "1" => $k
      ordered[1: "a", $k: "b"] => $o
      list[$o -> .keys, $o -> .values]
    `;
    expect(await run(code)).toEqual([['1'], ['b']]);
  });
});
