/* oxlint-disable vitest/no-standalone-expect -- tests are registered through rule(...).it, which the plugin does not recognise */
import { describe, expect, it } from 'vitest';
import {
  callable,
  createRuntimeContext,
  execute,
  parse,
  ParseError,
  TOKEN_TYPES,
  tokenize,
} from '@rcrsr/rill';
import type {
  PipeChainNode,
  RillValue,
  PostfixExprNode,
  ResolverResult,
  SchemeResolver,
  StatementNode,
  VariableNode,
} from '@rcrsr/rill';

import { run as runWithOptions } from '../helpers/runtime.js';
import { expectHalt } from '../helpers/halt.js';
import { rule } from '../helpers/rule.js';

async function run(code: string) {
  const ctx = createRuntimeContext({});
  const result = await execute(parse(code), ctx);
  return result.result;
}

/**
 * Structural provenance helper for postfix `[i]` index access: pulls the
 * single statement's PostfixExpr out and returns its terminal postfix
 * method's `type`. This discriminates a genuine `IndexAccess` postfix
 * method from a source that merely *evaluates* to the right-looking value
 * because it silently split into two statements (a bare receiver, then an
 * orphaned bracketed literal standing alone as its own statement).
 */
function terminalPostfixMethodType(ast: {
  statements: readonly StatementNode[];
}): string | undefined {
  const stmt = ast.statements[0];
  if (stmt?.type !== 'Statement') return undefined;
  const expr = stmt.expression;
  if (expr?.type !== 'PipeChain') return undefined;
  const head = (expr as PipeChainNode).head;
  if (head?.type !== 'PostfixExpr') return undefined;
  const methods = (head as PostfixExprNode).methods;
  if (methods.length === 0) return undefined;
  return methods[methods.length - 1]?.type;
}

/** All 12 KEYWORDS-table keyword names (packages/core/src/lexer/operators.ts). */
const KEYWORD_MEMBER_NAMES = [
  'true',
  'false',
  'break',
  'return',
  'yield',
  'pass',
  'assert',
  'error',
  'guard',
  'retry',
  'while',
  'do',
];

describe('implicit $ property access bug', () => {
  describe('property access on pipe value', () => {
    it('explicit $.field works', async () => {
      const result = await run('dict[a: 1] -> $.a');
      expect(result).toBe(1);
    });

    it('implicit .field should work', async () => {
      // .field should be sugar for $.field
      const result = await run('dict[a: 1] -> .a');
      expect(result).toBe(1);
    });

    it('explicit $.type in condition works', async () => {
      const result = await run(
        'dict[type: "json"] -> ($.type == "json") ? "yes" ! "no"'
      );
      expect(result).toBe('yes');
    });

    it('implicit .type in condition should work', async () => {
      // This currently fails with "Unknown method: type"
      const result = await run(
        'dict[type: "json"] -> (.type == "json") ? "yes" ! "no"'
      );
      expect(result).toBe('yes');
    });

    it('chained implicit property access', async () => {
      const result = await run('dict[a: dict[b: 1]] -> .a.b');
      expect(result).toBe(1);
    });
  });

  describe('trailing dot with no field name', () => {
    it('"$x." halts with RILL-P006 located at the dot', () => {
      try {
        parse('$x.');
        expect.fail('Should have thrown ParseError');
      } catch (err) {
        expect(err).toBeInstanceOf(ParseError);
        const parseErr = err as ParseError;
        expect(parseErr.errorId).toBe('RILL-P006');
        expect(parseErr.location).toEqual({ line: 1, column: 3, offset: 2 });
      }
    });
  });

  describe('method vs property disambiguation', () => {
    rule('string.len.count').it(
      '.len is a method (returns length)',
      async () => {
        const result = await run('"hello" -> .len');
        expect(result).toBe(5);
      }
    );

    it('.type is a property access (dict field)', async () => {
      const result = await run('dict[type: "test"] -> .type');
      expect(result).toBe('test');
    });
  });

  describe('dict key shadows built-in method name', () => {
    it('returns dict value when key matches built-in method name (non-callable)', async () => {
      // "model" is a vector built-in method. A dict key named "model" should
      // take priority over the built-in, returning the dict's own value.
      const result = await run('dict[model: "gpt-4"] => $msg\n$msg.model');
      expect(result).toBe('gpt-4');
    });

    it('invokes closure when dict key matching built-in name holds a closure', async () => {
      // When the dict value under the shadowing key is a callable, accessing
      // it as a method should invoke the closure, not the built-in.
      const result = await run(
        'dict[model: fn() { "custom" }] => $d\n$d.model()'
      );
      expect(result).toBe('custom');
    });

    it('returns dict value via implicit pipe access when key shadows built-in', async () => {
      // Same as above but using implicit $.field sugar via pipe.
      const result = await run('dict[model: "gpt-4"] -> .model');
      expect(result).toBe('gpt-4');
    });
  });

  describe('keyword names as dotted member access (issue #129)', () => {
    // A KEYWORDS-table token immediately following DOT or DOT_QUESTION is
    // retyped to METHOD_NAME by the lexer, so all 12 keyword names are valid
    // member names after a dot.

    describe('call form: $obj.<keyword>() invokes a dict-bound closure', () => {
      it.each(KEYWORD_MEMBER_NAMES)(
        'invokes the closure stored under key "%s"',
        async (keyword) => {
          const result = await run(
            `dict["${keyword}": fn() { "value-${keyword}" }] => $d\n$d.${keyword}()`
          );
          expect(result).toBe(`value-${keyword}`);
        }
      );
    });

    describe('bare property form: $obj.<keyword> reads a plain field', () => {
      it.each(KEYWORD_MEMBER_NAMES)(
        'reads the field stored under key "%s"',
        async (keyword) => {
          const result = await run(
            `dict["${keyword}": "field-${keyword}"] => $d\n$d.${keyword}`
          );
          expect(result).toBe(`field-${keyword}`);
        }
      );
    });

    describe('optional/existence form: $obj.?<keyword>', () => {
      it.each(KEYWORD_MEMBER_NAMES)(
        'reports existence for key "%s"',
        async (keyword) => {
          const present = await run(
            `dict["${keyword}": "x"] => $d\n$d.?${keyword}`
          );
          expect(present).toBe(true);

          const absent = await run(`dict["other": "x"] => $d\n$d.?${keyword}`);
          expect(absent).toBe(false);
        }
      );
    });

    describe('use<scheme:pkg.error> resource segment', () => {
      it('parses a keyword-named dot segment and resolves the joined resource', async () => {
        let capturedResource = '';
        const resolver: SchemeResolver = (resource: string): ResolverResult => {
          capturedResource = resource;
          return { kind: 'value', value: 'resolved' };
        };
        const result = await runWithOptions('use<host:pkg.error>', {
          resolvers: { host: resolver },
        });
        expect(result).toBe('resolved');
        expect(capturedResource).toBe('pkg.error');
      });
    });

    describe('non-interpolated literal snippets (corpus-parity visible)', () => {
      it('bare property form reads a keyword-named field', async () => {
        const result = await run('dict["while": "x"] => $d\n$d.while');
        expect(result).toBe('x');
      });

      it('call form invokes a closure stored under a keyword-named key', async () => {
        const result = await run(
          'dict["error": fn() { "v" }] => $d\n$d.error()'
        );
        expect(result).toBe('v');
      });

      it('use<host:pkg.error> resolves the joined resource via a declared source variable', async () => {
        const src = `use<host:pkg.error>`;
        let capturedResource = '';
        const resolver: SchemeResolver = (resource: string): ResolverResult => {
          capturedResource = resource;
          return { kind: 'value', value: 'resolved' };
        };
        const result = await runWithOptions(src, {
          resolvers: { host: resolver },
        });
        expect(result).toBe('resolved');
        expect(capturedResource).toBe('pkg.error');
      });
    });

    describe('compound-keyword-prefix names as dotted member access', () => {
      // retry, do, pass, and guard are also compound-keyword prefixes
      // (retry<, do<, pass<, guard{) in COMPOUND_KEYWORD_MAP. readIdentifier()
      // must suppress that compound check when the identifier immediately
      // follows DOT/DOT_QUESTION, so these retype to METHOD_NAME just like
      // the other keyword names.
      const COMPOUND_PREFIX_CASES = [
        { keyword: 'retry', opener: '<' },
        { keyword: 'do', opener: '<' },
        { keyword: 'pass', opener: '<' },
        { keyword: 'guard', opener: '{' },
      ];

      describe('tokenizer retypes the keyword to METHOD_NAME', () => {
        it.each(COMPOUND_PREFIX_CASES)(
          'retypes "$keyword$opener" after a dot to METHOD_NAME',
          ({ keyword, opener }) => {
            const tokens = tokenize(`$d.${keyword}${opener}`);
            const dot = tokens.find((t) => t.type === TOKEN_TYPES.DOT);
            expect(dot).toBeDefined();
            const dotIndex = tokens.indexOf(dot!);
            const next = tokens[dotIndex + 1];
            expect(next?.type).toBe(TOKEN_TYPES.METHOD_NAME);
            expect(next?.value).toBe(keyword);
          }
        );

        it.each(COMPOUND_PREFIX_CASES)(
          'retypes "$keyword$opener" after .? to METHOD_NAME',
          ({ keyword, opener }) => {
            const tokens = tokenize(`$d.?${keyword}${opener}`);
            const dotQuestion = tokens.find(
              (t) => t.type === TOKEN_TYPES.DOT_QUESTION
            );
            expect(dotQuestion).toBeDefined();
            const dotIndex = tokens.indexOf(dotQuestion!);
            const next = tokens[dotIndex + 1];
            expect(next?.type).toBe(TOKEN_TYPES.METHOD_NAME);
            expect(next?.value).toBe(keyword);
          }
        );

        it.each(COMPOUND_PREFIX_CASES)(
          'retypes "$keyword$opener" after a dot and whitespace to METHOD_NAME',
          ({ keyword, opener }) => {
            // The suppression keys off the preceding DOT *token*, not the
            // preceding character, so whitespace after the dot does not
            // resurrect the compound token. This matches the post-tokenize
            // METHOD_NAME rewrite, which is likewise token-based.
            const tokens = tokenize(`$d. ${keyword}${opener}`);
            const dot = tokens.find((t) => t.type === TOKEN_TYPES.DOT);
            expect(dot).toBeDefined();
            const next = tokens[tokens.indexOf(dot!) + 1];
            expect(next?.type).toBe(TOKEN_TYPES.METHOD_NAME);
            expect(next?.value).toBe(keyword);
          }
        );
      });

      describe('the accumulator "$@" does not suppress the compound check', () => {
        // `readVariable` emits DOLLAR for both the `$` that prefixes a name
        // and the self-contained `$@`, so suppressing on token type alone
        // would also suppress after `$@`, where no name follows. That made
        // `$@list[0]` fail with "keyword and bracket must be adjacent;
        // found whitespace" on source containing no whitespace at all.
        it.each(['$@list[0]', '$@dict[a: 1]', '$@ordered[a: 1]'])(
          'parses "%s"',
          (src) => {
            expect(() => parse(src)).not.toThrow();
          }
        );

        it('still suppresses after a plain "$"', () => {
          const tokens = tokenize('$list[0]');
          expect(tokens[1]?.type).toBe(TOKEN_TYPES.IDENTIFIER);
          expect(tokens[1]?.value).toBe('list');
          expect(tokens[2]?.type).toBe(TOKEN_TYPES.LBRACKET);
        });
      });

      describe('spread is unaffected: "..." is an ELLIPSIS token, not a dot', () => {
        // The `...` spread operator ends in `.`, so a character-level
        // "preceded by a dot" test would misread its trailing dot as member
        // access and break spread of a compound-keyword collection. Keyed off
        // the ELLIPSIS token instead, these keep emitting compound tokens.
        it.each([
          { src: 'list[...ordered[a: 1]]', type: TOKEN_TYPES.ORDERED_LBRACKET },
          { src: 'list[...guard{1}]', type: TOKEN_TYPES.GUARD_LBRACE },
        ])('keeps the compound token in "$src"', ({ src, type }) => {
          const tokens = tokenize(src);
          const ellipsis = tokens.find((t) => t.type === TOKEN_TYPES.ELLIPSIS);
          expect(ellipsis).toBeDefined();
          expect(tokens[tokens.indexOf(ellipsis!) + 1]?.type).toBe(type);
        });
      });

      describe('end-to-end evaluation with zero whitespace before the compound opener', () => {
        // These exercise the actual collision: the member name is immediately
        // followed by the same character that opens its compound-keyword form
        // elsewhere in the grammar (retry<, do<, pass<), with no whitespace
        // between them.
        it('parses "$d.retry<10" as a comparison against the "retry" field', async () => {
          const result = await run('dict["retry": 5] => $d\n$d.retry<10');
          expect(result).toBe(true);
        });

        it('parses "$d.do<10" as a comparison against the "do" field', async () => {
          const result = await run('dict["do": 20] => $d\n$d.do<10');
          expect(result).toBe(false);
        });

        it('parses "$d.pass<10" as a comparison against the "pass" field', async () => {
          const result = await run('dict["pass": 5] => $d\n$d.pass<10');
          expect(result).toBe(true);
        });
      });

      describe('"guard" has no zero-whitespace e2e case: "{" starts a new statement', () => {
        // `guard{` cannot be exercised as a single-expression e2e case the way
        // `retry<`, `do<`, and `pass<` are above. `<` continues the current
        // expression (a comparison), but `{` starts a new statement without
        // requiring a newline, so `$d.guard{ 1 }` always parses as two
        // statements: a bare `$d.guard` member access, then a wholly separate
        // (and discarded) `{ 1 }` block-literal statement. There is no
        // zero-whitespace source that both collides with the `guard{`
        // compound-keyword token and evaluates the member access inline the
        // way `$d.retry<10` does. This test asserts that real parse shape
        // directly, then confirms the member access half reads the field.
        it('parses "$d.guard{ 1 }" as a "guard" field access statement followed by a discarded block statement', () => {
          const ast = parse('dict["guard": 5] => $d\n$d.guard{ 1 }');
          expect(ast.statements).toHaveLength(3);

          const memberStatement = ast.statements[1];
          expect(memberStatement?.type).toBe('Statement');
          const memberHead = (memberStatement as StatementNode).expression.head;
          expect(memberHead.type).toBe('PostfixExpr');
          const variableNode = (memberHead as PostfixExprNode).primary;
          expect(variableNode.type).toBe('Variable');
          expect((variableNode as VariableNode).accessChain).toHaveLength(1);
          expect((variableNode as VariableNode).accessChain[0]).toMatchObject({
            kind: 'literal',
            field: 'guard',
          });

          const blockStatement = ast.statements[2];
          expect(blockStatement?.type).toBe('Statement');
          const blockHead = (blockStatement as StatementNode).expression.head;
          expect(blockHead.type).toBe('PostfixExpr');
          expect((blockHead as PostfixExprNode).primary.type).toBe('Block');
        });

        it('reads the "guard" field via "$d.guard" alone, confirming the member-access half of the split', async () => {
          const result = await run('dict["guard": 5] => $d\n$d.guard');
          expect(result).toBe(5);
        });
      });
    });
  });

  describe('postfix index access `[i]` on a literal receiver (issue #396)', () => {
    describe('structural provenance: terminal postfix method is IndexAccess', () => {
      it.each([
        'list[1,2,3][0]',
        'dict[a: 1]["a"]',
        'tuple[1,2][0]',
        '"abc"[0]',
        '(list[1,2,3])[0]',
      ])(
        '"%s" is a PostfixExpr whose last postfix method is IndexAccess',
        (src) => {
          const ast = parse(src);
          expect(
            terminalPostfixMethodType(
              ast as { statements: readonly StatementNode[] }
            )
          ).toBe('IndexAccess');
        }
      );
    });

    describe('value assertions for working cases', () => {
      it('list[1,2,3][0] evaluates to 1', async () => {
        expect(await run('list[1,2,3][0]')).toBe(1);
      });

      it('dict[a: 1]["a"] evaluates to 1', async () => {
        expect(await run('dict[a: 1]["a"]')).toBe(1);
      });

      it('(list[1,2,3])[0] evaluates to 1', async () => {
        expect(await run('(list[1,2,3])[0]')).toBe(1);
      });
    });

    describe('parity with the variable-chain form', () => {
      it('list[1,2,3][0] evaluates identically to list[1,2,3] => $l then $l[0]', async () => {
        const postfixResult = await run('list[1,2,3][0]');
        const variableChainResult = await run('list[1,2,3] => $l\n$l[0]');
        expect(postfixResult).toBe(1);
        expect(postfixResult).toBe(variableChainResult);
      });

      rule('selection.range').it(
        'an out-of-bounds index halts with the same error code on both forms',
        async () => {
          const postfixCtx = createRuntimeContext({});
          const variableChainCtx = createRuntimeContext({});
          let postfixError: unknown;
          let variableChainError: unknown;
          try {
            await execute(parse('list[1,2,3][10]'), postfixCtx);
          } catch (err) {
            postfixError = err;
          }
          try {
            await execute(parse('list[1,2,3] => $l\n$l[10]'), variableChainCtx);
          } catch (err) {
            variableChainError = err;
          }
          expect(postfixError).toHaveProperty('errorId', 'RILL-R009');
          expect(variableChainError).toHaveProperty('errorId', 'RILL-R009');
          expect((postfixError as { errorId: string }).errorId).toBe(
            (variableChainError as { errorId: string }).errorId
          );
        }
      );
    });

    describe('access parity for tuple indexing and non-indexable receivers (string)', () => {
      it('tuple[1,2][0] evaluates identically to tuple[1,2] => $t then $t[0]', async () => {
        const postfixResult = await run('tuple[1,2][0]');
        const variableChainResult = await run('tuple[1,2] => $t\n$t[0]');
        expect(postfixResult).toBe(1);
        expect(postfixResult).toBe(variableChainResult);
      });

      rule('selection.string').it(
        '"abc"[0] halts with the same error code as "abc" => $s then $s[0]',
        async () => {
          let postfixError: unknown;
          let variableChainError: unknown;
          try {
            await run('"abc"[0]');
          } catch (err) {
            postfixError = err;
          }
          try {
            await run('"abc" => $s\n$s[0]');
          } catch (err) {
            variableChainError = err;
          }
          expect(postfixError).toHaveProperty('errorId', 'RILL-R002');
          expect(variableChainError).toHaveProperty('errorId', 'RILL-R002');
          expect((postfixError as { errorId: string }).errorId).toBe(
            (variableChainError as { errorId: string }).errorId
          );
        }
      );
    });
  });

  describe('postfix index access `[i]` after a pipe-target dot chain (issue #396)', () => {
    it('"$x -> .items[0]" parses as one statement', () => {
      const script = 'dict[items: list[10,20,30]] => $x\n$x -> .items[0]';
      const ast = parse(script);
      expect(ast.statements.length).toBe(2);
    });

    it('"$x -> .items[0]" evaluates to the indexed element', async () => {
      const result = await run(
        'dict[items: list[10,20,30]] => $x\n$x -> .items[0]'
      );
      expect(result).toBe(10);
    });

    it('"$x -> .items[0]" evaluates identically to $x.items[0]', async () => {
      const script = 'dict[items: list[10,20,30]] => $x\n$x -> .items[0]';
      const variableChainScript =
        'dict[items: list[10,20,30]] => $x\n$x.items[0]';
      expect(await run(script)).toBe(await run(variableChainScript));
    });
  });

  describe('postfix type assertion/check `:type` after an index/method chain (issue #407)', () => {
    it('list[1,2,3][0]:number passes and returns the indexed value', async () => {
      expect(await run('list[1,2,3][0]:number')).toBe(1);
    });

    it('list[1,2,3][0]:?string is a type check that returns false on mismatch', async () => {
      expect(await run('list[1,2,3][0]:?string')).toBe(false);
    });

    it('list[1,2,3][0]:string halts with a type mismatch', async () => {
      await expectHalt(() => run('list[1,2,3][0]:string'), {
        code: 'TYPE_MISMATCH',
        messagePattern: 'expected string, got number',
      });
    });

    it('$x:number.foo — a postfix type assertion followed by a method chain — is unaffected', async () => {
      const script = 'dict[foo: "bar"] => $x\n$x:dict.foo';
      expect(await run(script)).toBe('bar');
    });
  });

  describe('postfix chaining after a same-line capture (=>)', () => {
    it('a capture target cannot be indexed: $a[0] is a parse error', () => {
      expect(() => parse('5 => $a[0]')).toThrow(ParseError);
    });

    it('a capture target cannot have a method call chained on: $a.upper is a parse error', () => {
      expect(() => parse('"x" => $a.upper')).toThrow(ParseError);
    });

    it('the capture still parses fine when the chain resumes on the pipe, not the capture', async () => {
      const result = await run('list["a", "b"] => $items -> .len');
      expect(result).toBe(2);
    });

    it('the capture still parses fine when postfix access is a separate, later statement', async () => {
      const result = await run('list["a", "b"] => $items\n$items[0]');
      expect(result).toBe('a');
    });
  });

  describe('non-integer and negative positional indexes', () => {
    rule('selection.index-integer').it(
      '$l[1.5] halts with #INVALID_INPUT',
      async () => {
        await expectHalt(() => run('list[1, 2, 3] => $l\n$l[1.5]'), {
          code: 'INVALID_INPUT',
        });
      }
    );

    it('escapes guard on $l[1.5] with the INVALID_INPUT code', async () => {
      await expectHalt(() => run('list[1, 2, 3] => $l\nguard { $l[1.5] }'), {
        code: 'INVALID_INPUT',
        messagePattern: 'List index must be an integer, got 1.5',
      });
    });

    rule('selection.negative').it(
      '$l[-1] returns the last element',
      async () => {
        expect(await run('list[1, 2, 3] => $l\n$l[-1]')).toBe(3);
      }
    );
  });
});

/** A host property function that returns the `n` field of its `self`. */
function selfN() {
  return callable((args) => {
    const self = args['self'] as Record<string, RillValue>;
    return self['n'] ?? -1;
  }, true);
}

describe('host property functions take self at the access site', () => {
  const rp = rule('selection.property');

  rp.it('runs on .name without parens with the dict as self', async () => {
    expect(
      await runWithOptions('dict[n: 5, count: $p] => $d\n$d.count', {
        variables: { p: selfN() },
      })
    ).toBe(5);
  });

  rp.it('runs on .name() with the dict as self', async () => {
    expect(
      await runWithOptions('dict[n: 5, count: $p] => $d\n$d.count()', {
        variables: { p: selfN() },
      })
    ).toBe(5);
  });

  rp.it('runs on .$k with the dict as self', async () => {
    expect(
      await runWithOptions(
        'dict[n: 5, count: $p] => $d\n"count" => $k\n$d.$k',
        { variables: { p: selfN() } }
      )
    ).toBe(5);
  });

  rp.it('runs on a bracket selection with the dict as self', async () => {
    expect(
      await runWithOptions('dict[n: 5, count: $p] => $d\n$d["count"]', {
        variables: { p: selfN() },
      })
    ).toBe(5);
  });

  rp.it('runs on destructure with the dict as self', async () => {
    expect(
      await runWithOptions('dict[n: 5, count: $p] -> destruct<count: $c>\n$c', {
        variables: { p: selfN() },
      })
    ).toBe(5);
  });

  rp.it('runs on an ordered receiver with the ordered as self', async () => {
    const getN = callable((args) => {
      const self = args['self'] as { __rill_ordered?: boolean };
      return self.__rill_ordered === true ? 7 : -1;
    }, true);
    expect(
      await runWithOptions('ordered[n: 5, count: $p] => $o\n$o.count', {
        variables: { p: getN },
      })
    ).toBe(7);
  });

  rp.it(
    'runs on .name() and -> .name() on an ordered receiver with the ordered as self',
    async () => {
      const getN = callable((args) => {
        const self = args['self'] as { __rill_ordered?: boolean };
        return self.__rill_ordered === true ? 7 : -1;
      }, true);
      const variables = { p: getN };
      expect(
        await runWithOptions('ordered[n: 5, count: $p] => $o\n$o.count()', {
          variables,
        })
      ).toBe(7);
      expect(
        await runWithOptions('ordered[n: 5, count: $p] => $o\n$o -> .count()', {
          variables,
        })
      ).toBe(7);
    }
  );

  rp.it('runs on dispatch with the dict as self', async () => {
    expect(
      await runWithOptions('dict[n: 5, count: $p] => $d\n"count" -> $d', {
        variables: { p: selfN() },
      })
    ).toBe(5);
  });

  rp.it('passes the innermost dict as self on a nested call', async () => {
    expect(
      await runWithOptions(
        'dict[n: 1, inner: dict[n: 2, count: $p]] => $outer\n$outer.inner.count()',
        { variables: { p: selfN() } }
      )
    ).toBe(2);
  });

  rp.it(
    'passes the innermost dict as self on hierarchical dispatch',
    async () => {
      expect(
        await runWithOptions(
          'dict[n: 1, inner: dict[n: 2, count: $p]] => $outer\nlist["inner", "count"] -> $outer',
          { variables: { p: selfN() } }
        )
      ).toBe(2);
    }
  );

  rp.it(
    'sees the overridden field when the dict is a spread copy',
    async () => {
      expect(
        await runWithOptions(
          'dict[n: 1, count: $p] => $u\ndict[...$u, n: 9].count',
          { variables: { p: selfN() } }
        )
      ).toBe(9);
    }
  );

  rp.it('sees the returned dict when a host function builds it', async () => {
    const app = {
      make: callable(() => ({ n: 3, count: selfN() })),
    };
    expect(
      await runWithOptions('$app.make().count()', { variables: { app } })
    ).toBe(3);
    expect(
      await runWithOptions('$app.make() => $m\n"count" -> $m', {
        variables: { app },
      })
    ).toBe(3);
  });

  rp.it('does not mutate the callable shared by two dicts', async () => {
    expect(
      await runWithOptions(
        'dict[n: 1, c: $p] => $a\ndict[n: 2, c: $p] => $b\n$a.c()',
        { variables: { p: selfN() } }
      )
    ).toBe(1);
  });

  rp.it('keeps an explicit argument on a property call', async () => {
    const twice = callable((args) => (args['self'] as number) * 2, true);
    expect(
      await runWithOptions('dict[double: $p] => $t\n$t.double(4)', {
        variables: { p: twice },
      })
    ).toBe(8);
  });
});

describe('a function read from a dict does not bind $', () => {
  const rn = rule('invocation.no-self-binding');

  rn.it('calls a stored function with only its own arguments', async () => {
    expect(await run('dict[f: fn(x) { $x }] => $d\n$d.f(7)')).toBe(7);
  });

  rn.it('rejects a body that reads $ as the dict', async () => {
    await expect(
      run('dict[name: "t", f: fn(x) { $.name }] => $d\n$d.f(7)')
    ).rejects.toHaveProperty('errorId', 'RILL-P029');
  });
});

describe('selection on a receiver without named fields', () => {
  rule('selection.no-name').it(
    'halts RILL-R003 for .name on a list, tuple, or scalar held in a variable',
    async () => {
      for (const decl of [
        'list[1] => $c',
        'tuple[1] => $c',
        '5 => $c',
        '"abc" => $c',
      ]) {
        await expectHalt(() => runWithOptions(`${decl}\n$c.a`), {
          code: 'RILL_R003',
          hostErrorId: 'RILL-R003',
          messagePattern: "Cannot access field 'a'",
        });
      }
    }
  );
});

describe('positional index forms', () => {
  rule('selection.index-integer').it(
    'halts #INVALID_INPUT for a non-integer index in every positional form',
    async () => {
      for (const src of [
        'list[1, 2] => $l\n1.5 => $k\n$l.$k',
        'list[1, 2] => $l\n$l.at(1.5)',
        'list[1, 2] => $l\n1.5 -> $l',
        'tuple[1, 2] => $t\n$t[1.5]',
        'tuple[1, 2] => $t\n1.5 => $k\n$t.$k',
        'tuple[1, 2] => $t\n1.5 -> $t',
        'ordered[a: 1, b: 2] => $o\n$o[1.5]',
        'ordered[a: 1, b: 2] => $o\n1.5 => $k\n$o.$k',
        '"abc".at(1.5)',
      ]) {
        await expectHalt(() => runWithOptions(src), {
          code: 'INVALID_INPUT',
          messagePattern: 'index must be an integer, got 1.5',
        });
      }
    }
  );

  rule('selection.negative').it(
    'reads -1 as the last element through .at, .$k, and dispatch',
    async () => {
      expect(await runWithOptions('list[1, 2, 3] => $l\n$l.at(-1)')).toBe(3);
      expect(await runWithOptions('list[1, 2, 3] => $l\n-1 -> $l')).toBe(3);
      expect(await runWithOptions('tuple[1, 2, 3] => $t\n$t.at(-1)')).toBe(3);
      expect(
        await runWithOptions('tuple[1, 2, 3] => $t\n-1 => $k\n$t.$k')
      ).toBe(3);
      expect(await runWithOptions('"abc".at(-1)')).toBe('c');
    }
  );
});

describe('Names that every host object inherits', () => {
  const NAMES = [
    'valueOf',
    'toString',
    'constructor',
    '__proto__',
    'hasOwnProperty',
  ];
  const READS = [
    '$d.NAME',
    '($d).NAME',
    '$d -> .NAME',
    '$d.NAME()',
    '"NAME" => $k\n$d.$k',
    '$d["NAME"]',
    '"NAME" -> $d',
  ];
  const cases = ['dict[a: 1]', 'ordered[a: 1]'].flatMap((receiver) =>
    NAMES.flatMap((name) =>
      READS.map((read) => ({
        receiver,
        name,
        read: read.replaceAll('NAME', name),
      }))
    )
  );

  rule('selection.missing').it.each(cases)(
    'halts on $read of $receiver as a missing key',
    async ({ receiver, read }) => {
      await expectHalt(() => run(`${receiver} => $d\n${read}`), {
        code: 'RILL_R009',
      });
    }
  );

  rule('selection.default').it.each(cases)(
    'recovers $read of $receiver with the fallback',
    async ({ receiver, read }) => {
      expect(await run(`${receiver} => $d\n${read} ?? 5`)).toBe(5);
    }
  );

  it.each(NAMES)('answers false to the probe for %s', async (name) => {
    expect(await run(`dict[a: 1] => $d\n$d.?${name}`)).toBe(false);
  });

  it.each(NAMES)('reads a stored %s key', async (name) => {
    expect(await run(`dict["${name}": 2] => $d\n$d.${name}`)).toBe(2);
  });

  it.each(NAMES)('reports %s on a list as an unknown name', async (name) => {
    await expectHalt(() => run(`list[1] => $l\n$l.${name}`), {
      code: 'RILL_R003',
    });
    await expectHalt(() => run(`list[1] -> .${name}`), { code: 'RILL_R007' });
  });

  it.each(NAMES)('reads the absent status field %s as empty', async (name) => {
    expect(await run(`1 => $n\n$n.!${name}`)).toBe('');
  });
});
