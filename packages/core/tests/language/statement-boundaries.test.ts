/* oxlint-disable vitest/no-standalone-expect -- tests are registered through rule(...).it, which the plugin does not recognise */
/**
 * Rill Runtime Tests: Statement Boundaries
 * Tests for whitespace handling and statement continuation/termination
 */

import { describe, expect, it } from 'vitest';
import { ParseError, parse } from '@rcrsr/rill';

import { run, runWithContext } from '../helpers/runtime.js';
import { expectHalt } from '../helpers/halt.js';
import { rule } from '../helpers/rule.js';

describe('Rill Runtime: Statement Boundaries', () => {
  describe('Single Line Continuations', () => {
    it('pipe and method on same line', async () => {
      expect(await run('"hello" -> .len')).toBe(5);
    });

    it('multiple pipes on same line', async () => {
      expect(await run('"hello" -> .len -> ($ * 2)')).toBe(10);
    });

    it('pipe to block on same line', async () => {
      expect(await run('"x" -> { "{$}y" }')).toBe('xy');
    });

    it('conditional with else on same line', async () => {
      expect(await run('false -> ? { "yes" } ! { "no" }')).toBe('no');
    });

    it('else-if chain on same line', async () => {
      expect(await run('"c" -> .eq("a") ? 1 ! .eq("b") ? 2 ! 3')).toBe(3);
    });

    it('pipe to capture on same line', async () => {
      expect(await run('"value" => $x\n$x')).toBe('value');
    });
  });

  describe('Statement Boundaries at Newlines', () => {
    describe('Variable Start ($)', () => {
      it('variable starts new statement after newline', async () => {
        const script = `"a" => $x
$x`;
        expect(await run(script)).toBe('a');
      });

      it('variable call starts new statement', async () => {
        const script = `fn(x) { $x } => $fn
$fn("test")`;
        expect(await run(script)).toBe('test');
      });
    });

    describe('Literal Start', () => {
      it('string starts new statement', async () => {
        const script = `"first" => $a
"second"`;
        expect(await run(script)).toBe('second');
      });

      it('number starts new statement', async () => {
        const script = `"ignored" => $a
42`;
        expect(await run(script)).toBe(42);
      });

      it('bool starts new statement', async () => {
        const script = `"ignored" => $a
true`;
        expect(await run(script)).toBe(true);
      });

      it('tuple starts new statement', async () => {
        const script = `"ignored" => $a
list[1, 2, 3]`;
        expect(await run(script)).toEqual([1, 2, 3]);
      });

      it('dict starts new statement', async () => {
        const script = `"ignored" => $a
dict[x: 1]`;
        expect(await run(script)).toEqual({ x: 1 });
      });
    });

    describe('Control Flow Start', () => {
      it('block starts new statement', async () => {
        const script = `"ignored" => $a
"block result" -> { $ }`;
        expect(await run(script)).toBe('block result');
      });
    });

    describe('Function Call Start', () => {
      it('function call starts new statement', async () => {
        const script = `"ignored" => $a
identity("explicit")`;
        expect(await run(script)).toBe('explicit');
      });
    });

    describe('Parenthesized Expression Start', () => {
      rule('statement.leading-bracket').it(
        'a "(" on the next line is not treated as a call on the prior name',
        () => {
          const script = 'foo\n(1 + 2)';
          const ast = parse(script);
          expect(ast.statements.length).toBe(2);
        }
      );

      it('a "(" on the next line is not treated as a call on a pipe-target property access', () => {
        const script = '5 -> $math.double\n(1)';
        const ast = parse(script);
        expect(ast.statements.length).toBe(2);
      });
    });
  });

  describe('Method Chaining', () => {
    it('method chain on single line', async () => {
      expect(await run('"hello".len')).toBe(5);
    });

    it('multiple methods chained', async () => {
      expect(await run('"  hello  ".trim.len')).toBe(5);
    });

    it('method with args', async () => {
      expect(await run('"hello world".split(" ").head')).toBe('hello');
    });
  });

  describe('Whitespace Handling', () => {
    it('ignores leading whitespace', async () => {
      const script = `    "hello"`;
      expect(await run(script)).toBe('hello');
    });

    it('ignores trailing whitespace', async () => {
      const script = `"hello"    `;
      expect(await run(script)).toBe('hello');
    });

    it('ignores blank lines between statements', async () => {
      const script = `"a" => $x

$x`;
      expect(await run(script)).toBe('a');
    });

    it('ignores multiple blank lines', async () => {
      const script = `"a" => $x



$x`;
      expect(await run(script)).toBe('a');
    });

    it('handles tabs and spaces in line', async () => {
      const script = `"hello"	-> 	.len`;
      expect(await run(script)).toBe(5);
    });
  });

  describe('Complex Multi-Statement Scripts', () => {
    rule('statement.order').it('multiple capture statements', async () => {
      // Mixed-type list [$greeting, $count] (string + number) not allowed.
      // Verify each variable independently via runWithContext.
      const { context } = await runWithContext(`"hello" => $greeting
5 => $count
$greeting`);
      expect(context.variables.get('greeting')).toBe('hello');
      expect(context.variables.get('count')).toBe(5);
    });

    rule('statement.variables').it(
      'capture then use in expression',
      async () => {
        const script = `"hello" -> .len => $length
$length -> ($ * 2)`;
        expect(await run(script)).toBe(10);
      }
    );

    it('for loop with block on same line', async () => {
      const script = `list[1, 2, 3] -> seq({ ($ > 1) ? ($ * 10) ! $ })`;
      expect(await run(script)).toEqual([1, 20, 30]);
    });

    it('capture, transform, and loop', async () => {
      const script = `"a,b,c".split(",") => $parts
$parts -> seq({ "{$}!" })`;
      expect(await run(script)).toEqual(['a!', 'b!', 'c!']);
    });

    it('nested control flow on single lines', async () => {
      const script = `list[1, 2, 3] -> seq({ ($ > 1) ? "big" ! "small" })`;
      expect(await run(script)).toEqual(['small', 'big', 'big']);
    });
  });

  describe('Edge Cases', () => {
    rule('statement.empty').it(
      'empty script errors (non-producing script → RILL-R043)',
      async () => {
        await expect(run('')).rejects.toHaveProperty('errorId', 'RILL-R043');
      }
    );

    rule('statement.empty').it(
      'whitespace-only script errors (non-producing script → RILL-R043)',
      async () => {
        await expect(run('   \n\n   ')).rejects.toHaveProperty(
          'errorId',
          'RILL-R043'
        );
      }
    );

    rule('statement.empty').it(
      'comment-only script errors (non-producing script → RILL-R043)',
      async () => {
        await expect(run('# just a comment')).rejects.toHaveProperty(
          'errorId',
          'RILL-R043'
        );
      }
    );

    it('handles CRLF line endings', async () => {
      const script = '"a" => $x\r\n"b" => $y\r\nlist[$x, $y]';
      expect(await run(script)).toEqual(['a', 'b']);
    });

    it('statement after comment', async () => {
      const script = `# comment
"hello"`;
      expect(await run(script)).toBe('hello');
    });

    it('inline comment does not affect statement', async () => {
      expect(await run('"hello" -> .len # get length')).toBe(5);
    });
  });

  describe('Parser Behavior', () => {
    rule('statement.trailing-operator').it(
      'a trailing -> at end of line continues onto the next line',
      async () => {
        const script = `"hello" ->
.len`;
        expect(await run(script)).toBe(5);
      }
    );

    it('rejects a trailing -> with nothing to continue onto', async () => {
      const script = `"hello" ->
`;
      const err = await run(script).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ParseError);
      expect((err as ParseError).errorId).toBe('RILL-P001');
    });

    it('else on newline is now part of conditional (multi-line support)', async () => {
      // With multi-line conditional support, ! after a conditional's then-branch
      // on a new line is now parsed as the else clause, not a separate statement
      const script = `false -> ? { "yes" }
! { "no" }`;
      // This now parses as a single conditional with else branch
      expect(await run(script)).toBe('no');
    });

    describe('Multi-line Function Call Arguments', () => {
      it('newline after opening paren in host call', async () => {
        const script = `identity(
"hello")`;
        expect(await run(script)).toBe('hello');
      });

      it('newline after comma in multi-arg closure call', async () => {
        const script = `fn(a, b) { $a + $b } => $add
$add(10,
20)`;
        expect(await run(script)).toBe(30);
      });

      it('multiple newlines between args in closure call', async () => {
        const script = `fn(a, b, c) { $a + $b + $c } => $sum
$sum(1,

2,

3)`;
        expect(await run(script)).toBe(6);
      });

      it('newline after opening paren in closure call', async () => {
        const script = `fn(x) { $x } => $fn
$fn(
"world")`;
        expect(await run(script)).toBe('world');
      });

      it('newline after opening paren in method call', async () => {
        const script = `"hello world".split(
" ") -> .head`;
        expect(await run(script)).toBe('hello');
      });

      it('newline before closing paren in host call', async () => {
        const script = `identity(
"hello"
)`;
        expect(await run(script)).toBe('hello');
      });

      it('newline before closing paren in closure call', async () => {
        const script = `fn(a, b) { $a + $b } => $add
$add(
10,
20
)`;
        expect(await run(script)).toBe(30);
      });

      it('newline before closing paren in method call', async () => {
        const script = `"hello world".split(
" "
) -> .head`;
        expect(await run(script)).toBe('hello');
      });

      it('fully expanded multi-line call', async () => {
        const script = `fn(a, b, c) { $a + $b + $c } => $sum
$sum(
  1,
  2,
  3
)`;
        expect(await run(script)).toBe(6);
      });
    });

    describe('Conditional Block Boundaries', () => {
      it('parses consecutive conditionals with blocks as separate statements', async () => {
        // Regression test: Two consecutive (cond) ? { block } conditionals
        // should parse as separate statements, not nested.
        const script = `true ? { "first" }

true ? { "second" }`;
        // Both conditionals execute, last one wins
        expect(await run(script)).toBe('second');
      });

      it('parses conditional blocks in do-while without postfix invocation', async () => {
        // Regression test: Original bug reproduction case.
        // (cond) ? { block } followed by (cond2) on next line should NOT
        // parse (cond2) as postfix invocation of the conditional result.
        const script = `fn(path) { "draft" } => $get_status

fn(doc_path, target_status, max_attempts) {
  0 -> do {
    $get_status($doc_path) => $new_status

    ($new_status == $target_status) ? {
      $max_attempts -> return
    }

    ($new_status == "draft") ? {
      log("improving")
    }

    $ + 1
  } while ($ < $max_attempts)
} => $review_loop

$review_loop("spec.md", "plan-ready", 3)`;
        // Should execute 3 iterations and return 3, not throw "Cannot invoke non-callable"
        expect(await run(script)).toBe(3);
      });

      it('still prevents postfix invocation after conditional with terminator', async () => {
        // Regression test: Verify 0.7.0 fix still works.
        // (cond) ? { break } followed by (expr) should NOT parse (expr)
        // as invocation since break is a terminator.
        const script = `fn(n) {
  0 -> do {
    ($ == $n) ? { $ -> break }
    $ + 1
  } while ($ < 10)
} => $loop

$loop(5)`;
        // Should break at 5, not attempt to invoke 5 as a function
        expect(await run(script)).toBe(5);
      });

      it('closure literal followed by a newline then a parenthesized expression is two statements', async () => {
        // Regression test: a closure body's closing brace followed by a
        // newline and an unrelated parenthesized expression must not be
        // treated as a same-statement postfix invocation of the closure.
        const script = `fn(x) { $x * 2 }\n(5)`;
        const ast = parse(script);
        expect(ast.statements.length).toBe(2);
        expect(await run(script)).toBe(5);
      });

      it('closure literal followed by a newline then a property access is two statements', async () => {
        const script = `fn() { 1 }\n.len`;
        const ast = parse(script);
        expect(ast.statements.length).toBe(2);
        await expect(run(script)).rejects.toHaveProperty(
          'errorId',
          'RILL-R005'
        );
      });

      it('bare block followed by newline then parenthesized expression stays two statements', async () => {
        const script = `{ 2 * 3 }\n(5)`;
        const ast = parse(script);
        expect(ast.statements.length).toBe(2);
        expect(await run(script)).toBe(5);
      });

      it('same-line return type annotation still parses after a closure body', async () => {
        const script = `fn(x):number { $x } => $f\n$f(5)`;
        expect(await run(script)).toBe(5);
      });

      it('allows postfix invocation after conditional with non-block then-branch', async () => {
        // Verify that postfix invocation still works when then-branch is NOT a block.
        // (cond) ? value followed by (args) should parse as invocation if value is callable.
        const script = `fn(x) { $x * 2 } => $double

(true ? $double ! $double)(5)`;
        // Conditional returns $double, then (5) invokes it as postfix
        expect(await run(script)).toBe(10);
      });
    });

    describe('Conditional without else-branch does not consume a leading newline speculatively', () => {
      it('a bare then-branch followed by newline and a minus-prefixed line is two statements', async () => {
        const script = 'true ? 5\n- 1';
        const ast = parse(script);
        expect(ast.statements.length).toBe(2);
        expect(await run(script)).toBe(-1);
      });

      it('a then/else conditional followed by newline and a minus-prefixed line is unaffected', async () => {
        const script = 'true ? 5 ! 3\n- 1';
        const ast = parse(script);
        expect(ast.statements.length).toBe(2);
        expect(await run(script)).toBe(-1);
      });

      it('a plain number followed by newline and a minus-prefixed line is unaffected', async () => {
        const script = '5\n- 1';
        const ast = parse(script);
        expect(ast.statements.length).toBe(2);
        expect(await run(script)).toBe(-1);
      });

      it('a bare then-branch followed by newline and an && continuation does not join into one expression', async () => {
        const script = 'true ? true\n&& false';
        try {
          parse(script);
          expect.unreachable('expected parse to throw');
        } catch (error) {
          expect(error).toHaveProperty('errorId', 'RILL-P001');
        }
      });

      it('a bare then-branch followed by newline and a *-prefixed line does not join into one expression', async () => {
        const script = 'true ? 2\n* 3';
        try {
          parse(script);
          expect.unreachable('expected parse to throw');
        } catch (error) {
          expect(error).toHaveProperty('errorId', 'RILL-P001');
        }
      });

      it('a bare then-branch followed by newline then a bang else-marker still forms one conditional', async () => {
        const script = 'true ? 5\n! 3';
        const ast = parse(script);
        expect(ast.statements.length).toBe(1);
        expect(await run(script)).toBe(5);
      });
    });

    describe('Postfix index access `[i]` joins onto its receiver on the same line (issue #396)', () => {
      // Primary provenance check: each of these must parse as ONE statement.
      // A regression that silently re-splits `expr[i]` into two statements
      // (a bare receiver statement, then an orphaned `[i]` tuple-literal
      // statement) would otherwise still produce a plausible-looking value
      // for some of these, masking the split. Statement count is the
      // discriminator that catches that failure mode even when the value
      // looks right.
      it.each([
        'list[1,2,3][0]',
        '[1,2,3][0]',
        'dict[a: 1]["a"]',
        'tuple[1,2][0]',
        '"abc"[0]',
        '(list[1,2,3])[0]',
      ])('"%s" parses as exactly one statement', (src) => {
        const ast = parse(src);
        expect(ast.statements.length).toBe(1);
      });

      it('a receiver followed by "[i]" on the next line remains two statements', () => {
        const script = 'list[1,2,3]\n[0]';
        const ast = parse(script);
        expect(ast.statements.length).toBe(2);
      });
    });

    describe('Postfix index access `[i]` joins onto an existence-check receiver (issue #396)', () => {
      it.each(['$d.?a[0]', '$d.?a.b[0]'])(
        '"%s" parses as exactly one statement',
        (src) => {
          const ast = parse(`dict[a: dict[b: true]] => $d\n${src}`);
          expect(ast.statements.length).toBe(2);
        }
      );

      it('"$d.?a[0]" halts with RILL-R002 (cannot index a boolean)', async () => {
        let error: unknown;
        try {
          await run('dict[a: true] => $d\n$d.?a[0]');
        } catch (err) {
          error = err;
        }
        expect(error).toHaveProperty('errorId', 'RILL-R002');
      });
    });

    describe('Postfix index access `[i]` joins onto a bare/host-call pipe target', () => {
      it('"list[3,1,2] -> sort[0]" parses as exactly one statement', () => {
        const ast = parse('list[3,1,2] -> sort[0]');
        expect(ast.statements.length).toBe(1);
      });

      it('a bare host-call pipe target followed by "[i]" on the next line remains two statements', async () => {
        const script = `list[3,1,2] -> sort
[0]`;
        const ast = parse(script);
        expect(ast.statements.length).toBe(2);
        expect(await run(script)).toEqual([0]);
      });
    });

    describe('Postfix type operation `:type` joins onto its receiver across a newline', () => {
      it.each(['5\n:number', '5\n:?number'])(
        '"%s" parses as exactly one statement',
        (src) => {
          const ast = parse(src);
          expect(ast.statements.length).toBe(1);
        }
      );

      it('"5\\n:number" evaluates identically to "5:number" on one line', async () => {
        expect(await run('5\n:number')).toBe(await run('5:number'));
      });

      it('"5\\n:?number" evaluates identically to "5:?number" on one line', async () => {
        expect(await run('5\n:?number')).toBe(await run('5:?number'));
      });
    });

    describe('Trailing connective tokens: continuation vs. genuine boundary', () => {
      it('a bare capture $name is still a complete statement on its own', async () => {
        const ast = parse('5 => $x\n$x');
        expect(ast.statements).toHaveLength(2);
      });

      it('a conditional with no trailing ? or ! is a complete statement', async () => {
        const ast = parse('true ? 1 ! 2\n"next"');
        expect(ast.statements).toHaveLength(2);
      });

      it('a bare status probe .! with no trailing newline ambiguity parses as one statement', () => {
        const ast = parse('$x.!');
        expect(ast.statements).toHaveLength(1);
      });

      it('rejects a trailing => with nothing to capture into', async () => {
        const script = `5 =>
`;
        const err = await run(script).catch((e: unknown) => e);
        expect(err).toBeInstanceOf(ParseError);
        expect((err as ParseError).errorId).toBe('RILL-P001');
      });

      it('rejects a trailing ? with no then-branch to continue onto', async () => {
        const script = `true ?
`;
        const err = await run(script).catch((e: unknown) => e);
        expect(err).toBeInstanceOf(ParseError);
        expect((err as ParseError).errorId).toBe('RILL-P001');
      });

      it('rejects a bare capture target followed directly by an index (no postfix on captures)', () => {
        expect(() => parse('5 => $a[0]')).toThrow();
      });
    });
  });

  describe('Statement rules', () => {
    rule('statement.same-line').it(
      'reads two statements on one line',
      async () => {
        expect(await run('1 2')).toBe(2);
        expect(await run('1 => $a 2')).toBe(2);
        expect(await run('1 => $a 2\n$a')).toBe(1);
      }
    );

    rule('statement.leading-operator').it.each([
      ['+', '1\n+ 2'],
      ['*', '2\n* 3'],
      ['/', '1\n/ 2'],
      ['%', '1\n% 2'],
      ['==', '1\n== 1'],
      ['<', '1\n< 2'],
      ['>=', '1\n>= 2'],
      ['&&', 'true\n&& false'],
      ['??', '1\n?? 2'],
    ])('rejects a line that begins with %s', async (_op, source) => {
      await expect(run(source)).rejects.toMatchObject({ errorId: 'RILL-P001' });
    });

    rule('statement.leading-operator').it(
      'starts a new statement at a line that begins with -',
      async () => {
        expect(await run('1\n- 2')).toBe(-2);
      }
    );

    rule('statement.order').it('runs statements in source order', async () => {
      expect(await run('1 => $a\n$a + 1 => $b\n$b * 10')).toBe(20);
    });

    rule('statement.no-carry').it(
      'does not bind $ to the previous result at the top level',
      async () => {
        await expect(run('5\n$')).rejects.toMatchObject({
          errorId: 'RILL-R005',
        });
        await expectHalt(() => run('guard {\n5\n$\n}'), {
          code: 'RILL_R005',
          messagePattern: 'Undefined variable: $',
        });
      }
    );

    rule('statement.block-dollar').it(
      'gives every statement in a block the same $',
      async () => {
        expect(await run('5 -> {\n1\n2\n$\n}')).toBe(5);
        expect(await run('5 -> {\n1 => $a\n$a + $\n}')).toBe(6);
        expect(await run('3 -> {\n$ + 1\n$ * 10\n}')).toBe(30);
      }
    );

    rule('statement.continuation').it(
      'continues the chain at a line that begins with an arrow',
      async () => {
        expect(await run('5\n-> { $ + 1 }')).toBe(6);
        expect(await run('5\n=> $x\n$x')).toBe(5);
        expect(await run('1 -> { $ + 1 }\n-> { $ * 2 }\n-> { $ - 1 }')).toBe(3);
        expect(await run('5\n\n-> { $ + 1 }')).toBe(6);
        expect(await run('5\n# a comment\n-> { $ + 1 }')).toBe(6);
      }
    );

    rule('statement.result').it(
      'yields the last statement of a script and a block',
      async () => {
        expect(await run('1\n2\n3')).toBe(3);
        expect(await run('0 -> {\n$ + 1\n$ + 2\n}')).toBe(2);
      }
    );

    rule('statement.return').it(
      'ends the script at a top-level return',
      async () => {
        expect(await run('"x" -> return\n"y"')).toBe('x');
        expect(await run('"x" -> return\n$undefined')).toBe('x');
      }
    );

    rule('statement.empty').it(
      'halts a script of only frontmatter with RILL-R043',
      async () => {
        await expect(run('---\nk: v\n---\n')).rejects.toMatchObject({
          errorId: 'RILL-R043',
        });
      }
    );

    rule('statement.trailing-operator').it(
      'continues after a trailing - < >= or ||',
      async () => {
        expect(await run('5 -\n2')).toBe(3);
        expect(await run('1 <\n2')).toBe(true);
        expect(await run('2 >=\n1')).toBe(true);
        expect(await run('false ||\ntrue')).toBe(true);
        expect(await run('2 *\n# a comment\n3')).toBe(6);
      }
    );

    rule('statement.leading-bracket').it(
      'reads a bracket at line start as a new list',
      async () => {
        expect(await run('list[1, 2] => $l\n$l\n[0]')).toEqual([0]);
        expect(await run('fn(x) { $x } => $f\n$f\n(1)')).toBe(1);
      }
    );
  });
});
