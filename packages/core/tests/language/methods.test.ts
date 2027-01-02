/* oxlint-disable vitest/no-standalone-expect -- tests are registered through rule(...).it, which the plugin does not recognise */
/**
 * Rill Runtime Tests: Built-in Methods
 * Tests for string methods, pattern methods, comparison methods
 */

import { createVector } from '@rcrsr/rill';
import { describe, expect, it } from 'vitest';

import { createLogCollector, run } from '../helpers/runtime.js';
import { expectHalt } from '../helpers/halt.js';
import { rule } from '../helpers/rule.js';

describe('Rill Runtime: Built-in Methods', () => {
  describe('.empty', () => {
    rule('vacancy.empty').it('returns true for empty string', async () => {
      expect(await run('"" -> .empty')).toBe(true);
    });

    it('returns false for non-empty string', async () => {
      expect(await run('"x" -> .empty')).toBe(false);
    });

    it('errors for undefined variable (no null in rill)', async () => {
      await expect(run('$undefined -> .empty')).rejects.toThrow(
        'Undefined variable'
      );
    });

    rule('vacancy.empty').it('returns true for empty list', async () => {
      expect(await run('list[] -> .empty')).toBe(true);
    });

    it('returns false for non-empty list', async () => {
      expect(await run('list[1] -> .empty')).toBe(false);
    });

    rule('vacancy.empty').it('returns true for empty dict', async () => {
      expect(await run('dict[] -> .empty')).toBe(true);
    });

    it('returns false for non-empty dict', async () => {
      expect(await run('dict[a: 1] -> .empty')).toBe(false);
    });

    it('halts for number operand', async () => {
      await expect(run('0 -> .empty')).rejects.toThrow(
        "Method 'empty' not supported on number"
      );
    });

    it('halts for boolean operand', async () => {
      await expect(run('true -> .empty')).rejects.toThrow(
        "Method 'empty' not supported on bool"
      );
    });

    rule('vacancy.empty').it('returns true for empty tuple', async () => {
      expect(await run('tuple[] -> .empty')).toBe(true);
    });

    it('returns false for non-empty tuple', async () => {
      expect(await run('tuple[1, 2] -> .empty')).toBe(false);
    });

    rule('vacancy.empty').it('returns true for empty ordered', async () => {
      expect(await run('ordered[] -> .empty')).toBe(true);
    });

    it('returns false for non-empty ordered', async () => {
      expect(await run('ordered[a: 1] -> .empty')).toBe(false);
    });
  });

  describe('.lines', () => {
    rule('string.lines.newline').it('splits on newlines', async () => {
      expect(await run('"a\\nb\\nc" -> .lines')).toEqual(['a', 'b', 'c']);
    });

    it('returns single element for no newlines', async () => {
      expect(await run('"abc" -> .lines')).toEqual(['abc']);
    });

    it('handles empty string', async () => {
      expect(await run('"" -> .lines')).toEqual(['']);
    });

    rule('string.lines.newline').it('handles trailing newline', async () => {
      expect(await run('"a\\nb\\n" -> .lines')).toEqual(['a', 'b', '']);
    });
  });

  describe('log() global function', () => {
    rule('log.value', 'log.text').it(
      'passes through value unchanged',
      async () => {
        const { logs, callbacks } = createLogCollector();
        const result = await run('"hello" -> log', { callbacks });
        expect(result).toBe('hello');
        expect(logs).toEqual(['hello']);
      }
    );

    rule('log.value').it('logs and continues in chain', async () => {
      const { logs, callbacks } = createLogCollector();
      const result = await run('"test" -> log -> .contains("e")', {
        callbacks,
      });
      expect(result).toBe(true);
      expect(logs).toEqual(['test']);
    });

    rule('log.text').it('logs numbers', async () => {
      const { logs, callbacks } = createLogCollector();
      await run('42 -> log', { callbacks });
      expect(logs).toEqual(['42']);
    });

    rule('log.text').it('logs tuples', async () => {
      const { logs, callbacks } = createLogCollector();
      await run('list[1, 2, 3] -> log', { callbacks });
      expect(logs).toEqual(['list[1, 2, 3]']);
    });
  });

  describe('.contains', () => {
    it('returns true when substring found', async () => {
      expect(await run('"hello world" -> .contains("world")')).toBe(true);
    });

    it('returns false when substring not found', async () => {
      expect(await run('"hello world" -> .contains("xyz")')).toBe(false);
    });

    rule('string.contains.text').it(
      'returns true for empty substring',
      async () => {
        expect(await run('"hello" -> .contains("")')).toBe(true);
      }
    );

    it('returns false for empty string searching non-empty', async () => {
      expect(await run('"" -> .contains("x")')).toBe(false);
    });

    rule('string.contains.text').it('is case sensitive', async () => {
      expect(await run('"Hello" -> .contains("hello")')).toBe(false);
    });
  });

  describe('.match', () => {
    it('returns match info with matched text', async () => {
      const result = await run('"hello world" -> .match("world")');
      expect(result).toEqual({ matched: 'world', index: 6, groups: [] });
    });

    rule('string.match.none').it(
      'returns empty dict for no match',
      async () => {
        expect(await run('"hello" -> .match("world")')).toEqual({});
      }
    );

    it('returns capture groups', async () => {
      const result = await run('"error: 42" -> .match("error: (\\\\d+)")');
      expect(result).toEqual({
        matched: 'error: 42',
        index: 0,
        groups: ['42'],
      });
    });

    rule('string.match.first').it(
      'returns multiple capture groups',
      async () => {
        const result = await run(
          '"v1.2.3" -> .match("v(\\\\d+)\\\\.(\\\\d+)\\\\.(\\\\d+)")'
        );
        expect(result).toEqual({
          matched: 'v1.2.3',
          index: 0,
          groups: ['1', '2', '3'],
        });
      }
    );

    rule('regex.invalid').it(
      'halts with #INVALID_INPUT for invalid regex',
      async () => {
        await expectHalt(() => run('"test" -> .match("[")'), {
          code: 'INVALID_INPUT',
        });
      }
    );

    rule('regex.invalid').it(
      'invalid regex halt is catchable via guard',
      async () => {
        const result = await run(
          'guard { "test" -> .match("[") } ?? "recovered"'
        );
        expect(result).toBe('recovered');
      }
    );

    rule('string.match.first').it(
      'matches at any position and reports index',
      async () => {
        const result = await run('"abc123xyz" -> .match("[0-9]+")');
        expect(result).toEqual({ matched: '123', index: 3, groups: [] });
      }
    );

    it('works in conditionals with .empty check', async () => {
      expect(
        await run(
          '"error: 42" -> .match("error: (\\\\d+)") -> !.empty ? $.groups[0] ! "none"'
        )
      ).toBe('42');
    });

    it('returns empty for no match in conditional', async () => {
      expect(
        await run(
          '"hello" -> .match("error: (\\\\d+)") -> !.empty ? $.groups[0] ! "none"'
        )
      ).toBe('none');
    });

    rule('string.match.unset-group').it(
      'maps an unmatched optional capture group to "" instead of undefined',
      async () => {
        const result = await run('"abc" -> .match("(a)(x)?(c)?")');
        expect(result).toEqual({
          matched: 'a',
          index: 0,
          groups: ['a', '', ''],
        });
      }
    );
  });

  describe('.is_match', () => {
    it('returns true when pattern matches', async () => {
      expect(await run('"hello123" -> .is_match("[0-9]+")')).toBe(true);
    });

    it('returns false when pattern does not match', async () => {
      expect(await run('"hello" -> .is_match("[0-9]+")')).toBe(false);
    });

    it('halts with #INVALID_INPUT for invalid regex', async () => {
      await expectHalt(() => run('"test" -> .is_match("[")'), {
        code: 'INVALID_INPUT',
      });
    });

    it('invalid regex halt is catchable via guard', async () => {
      const result = await run(
        'guard { "test" -> .is_match("[") } ?? "recovered"'
      );
      expect(result).toBe('recovered');
    });

    rule('string.is_match.anywhere').it(
      'matches partial patterns',
      async () => {
        expect(await run('"abc123xyz" -> .is_match("[0-9]")')).toBe(true);
      }
    );
  });

  describe('.starts_with', () => {
    it('returns true when string starts with prefix', async () => {
      expect(await run('"hello world" -> .starts_with("hello")')).toBe(true);
    });

    it('returns false when string does not start with prefix', async () => {
      expect(await run('"hello world" -> .starts_with("world")')).toBe(false);
    });

    rule('string.starts_with.prefix').it(
      'returns true for empty prefix',
      async () => {
        expect(await run('"hello" -> .starts_with("")')).toBe(true);
      }
    );

    rule('string.starts_with.prefix').it('is case sensitive', async () => {
      expect(await run('"Hello" -> .starts_with("hello")')).toBe(false);
    });
  });

  describe('.ends_with', () => {
    it('returns true when string ends with suffix', async () => {
      expect(await run('"file.txt" -> .ends_with(".txt")')).toBe(true);
    });

    it('returns false when string does not end with suffix', async () => {
      expect(await run('"file.txt" -> .ends_with(".md")')).toBe(false);
    });

    rule('string.ends_with.suffix').it(
      'returns true for empty suffix',
      async () => {
        expect(await run('"hello" -> .ends_with("")')).toBe(true);
      }
    );

    rule('string.ends_with.suffix').it('is case sensitive', async () => {
      expect(await run('"File.TXT" -> .ends_with(".txt")')).toBe(false);
    });
  });

  describe('.lower', () => {
    rule('string.lower.case').it('converts to lowercase', async () => {
      expect(await run('"Hello World" -> .lower')).toBe('hello world');
    });

    it('handles already lowercase', async () => {
      expect(await run('"hello" -> .lower')).toBe('hello');
    });

    it('handles mixed case', async () => {
      expect(await run('"HeLLo WoRLD" -> .lower')).toBe('hello world');
    });

    it('handles empty string', async () => {
      expect(await run('"" -> .lower')).toBe('');
    });
  });

  describe('.upper', () => {
    rule('string.upper.case').it('converts to uppercase', async () => {
      expect(await run('"Hello World" -> .upper')).toBe('HELLO WORLD');
    });

    it('handles already uppercase', async () => {
      expect(await run('"HELLO" -> .upper')).toBe('HELLO');
    });

    it('handles mixed case', async () => {
      expect(await run('"HeLLo WoRLD" -> .upper')).toBe('HELLO WORLD');
    });

    it('handles empty string', async () => {
      expect(await run('"" -> .upper')).toBe('');
    });
  });

  describe('.replace', () => {
    rule('string.replace.first').it('replaces first match', async () => {
      expect(await run('"a-b-c" -> .replace("-", "_")')).toBe('a_b-c');
    });

    it('replaces regex pattern', async () => {
      expect(await run('"a1b2c3" -> .replace("[0-9]", "X")')).toBe('aXb2c3');
    });

    rule('string.replace.first').it(
      'returns original for no match',
      async () => {
        expect(await run('"hello" -> .replace("x", "y")')).toBe('hello');
      }
    );

    it('halts with #INVALID_INPUT for invalid regex', async () => {
      await expectHalt(() => run('"test" -> .replace("[", "_")'), {
        code: 'INVALID_INPUT',
      });
    });

    it('invalid regex halt is catchable via guard', async () => {
      const result = await run(
        'guard { "test" -> .replace("[", "_") } ?? "recovered"'
      );
      expect(result).toBe('recovered');
    });

    it('handles empty replacement', async () => {
      expect(await run('"hello" -> .replace("l", "")')).toBe('helo');
    });
  });

  describe('.replace_all', () => {
    rule('string.replace_all.every').it('replaces all matches', async () => {
      expect(await run('"a-b-c" -> .replace_all("-", "_")')).toBe('a_b_c');
    });

    it('replaces all regex matches', async () => {
      expect(await run('"a1b2c3" -> .replace_all("[0-9]", "X")')).toBe(
        'aXbXcX'
      );
    });

    it('returns original for no match', async () => {
      expect(await run('"hello" -> .replace_all("x", "y")')).toBe('hello');
    });

    it('halts with #INVALID_INPUT for invalid regex', async () => {
      await expectHalt(() => run('"test" -> .replace_all("[", "_")'), {
        code: 'INVALID_INPUT',
      });
    });

    it('invalid regex halt is catchable via guard', async () => {
      const result = await run(
        'guard { "test" -> .replace_all("[", "_") } ?? "recovered"'
      );
      expect(result).toBe('recovered');
    });

    it('handles empty replacement', async () => {
      expect(await run('"hello" -> .replace_all("l", "")')).toBe('heo');
    });
  });

  describe('.index_of', () => {
    rule('string.index_of.position').it(
      'returns position of first match',
      async () => {
        expect(await run('"hello world" -> .index_of("o")')).toBe(4);
      }
    );

    rule('string.index_of.absent').it('returns -1 for no match', async () => {
      expect(await run('"hello" -> .index_of("x")')).toBe(-1);
    });

    it('returns 0 for match at start', async () => {
      expect(await run('"hello" -> .index_of("h")')).toBe(0);
    });

    it('finds substring position', async () => {
      expect(await run('"hello world" -> .index_of("world")')).toBe(6);
    });

    rule('string.index_of.position').it(
      'handles empty search string',
      async () => {
        expect(await run('"hello" -> .index_of("")')).toBe(0);
      }
    );
  });

  describe('.repeat', () => {
    rule('string.repeat.count').it('repeats string n times', async () => {
      expect(await run('"ab" -> .repeat(3)')).toBe('ababab');
    });

    rule('string.repeat.count').it(
      'returns empty for zero repeats',
      async () => {
        expect(await run('"ab" -> .repeat(0)')).toBe('');
      }
    );

    it('returns original for one repeat', async () => {
      expect(await run('"ab" -> .repeat(1)')).toBe('ab');
    });

    rule('string.repeat.invalid').it(
      'halts with #INVALID_INPUT on negative number',
      async () => {
        await expectHalt(() => run('"ab" -> .repeat(-1)'), {
          code: 'INVALID_INPUT',
        });
      }
    );

    it('handles empty string', async () => {
      expect(await run('"" -> .repeat(5)')).toBe('');
    });

    rule('value-size.string').it(
      'halts with #INVALID_INPUT when the result would be too large to allocate',
      async () => {
        await expectHalt(() => run('"ab" -> .repeat(10000000000)'), {
          code: 'INVALID_INPUT',
        });
      }
    );

    rule('value-size.string').it(
      'oversized repeat halt is catchable via guard',
      async () => {
        const result = await run(
          'guard { "ab" -> .repeat(10000000000) } ?? "recovered"'
        );
        expect(result).toBe('recovered');
      }
    );
  });

  describe('strings built past the maximum length', () => {
    // Two copies of this string exceed the longest string the runtime holds.
    const HALF = '"a" -> .repeat(300000000) => $s\n';

    rule('value-size.string').it.each([
      ['interpolation', 'guard { "{$s}{$s}" }'],
      ['.join', 'guard { list[$s, $s] -> .join("") }'],
      ['-> string', 'guard { list[$s, $s] -> string }'],
    ])('catches the #INVALID_INPUT halt of %s', async (_name, source) => {
      expect(await run(`${HALF}${source} => $r\n"{$r.!code}"`)).toBe(
        '#INVALID_INPUT'
      );
    });
  });

  describe('.pad_start', () => {
    rule('string.pad_start.fill').it(
      'pads start with spaces by default',
      async () => {
        expect(await run('"42" -> .pad_start(5)')).toBe('   42');
      }
    );

    it('pads start with custom fill', async () => {
      expect(await run('"42" -> .pad_start(5, "0")')).toBe('00042');
    });

    rule('string.pad_start.unchanged').it(
      'does not truncate if already long enough',
      async () => {
        expect(await run('"hello" -> .pad_start(3)')).toBe('hello');
      }
    );

    rule('string.pad_start.fill').it('handles multi-char fill', async () => {
      expect(await run('"1" -> .pad_start(5, "ab")')).toBe('abab1');
    });

    rule('value-size.string').it(
      'halts with #INVALID_INPUT when the result would be too large to allocate',
      async () => {
        await expectHalt(() => run('"ab" -> .pad_start(10000000000)'), {
          code: 'INVALID_INPUT',
        });
      }
    );

    rule('value-size.string').it(
      'oversized pad_start halt is catchable via guard',
      async () => {
        const result = await run(
          'guard { "ab" -> .pad_start(10000000000) } ?? "recovered"'
        );
        expect(result).toBe('recovered');
      }
    );
  });

  describe('.pad_end', () => {
    rule('string.pad_end.fill').it(
      'pads end with spaces by default',
      async () => {
        expect(await run('"42" -> .pad_end(5)')).toBe('42   ');
      }
    );

    it('pads end with custom fill', async () => {
      expect(await run('"42" -> .pad_end(5, "0")')).toBe('42000');
    });

    rule('string.pad_end.unchanged').it(
      'does not truncate if already long enough',
      async () => {
        expect(await run('"hello" -> .pad_end(3)')).toBe('hello');
      }
    );

    rule('string.pad_end.fill').it('handles multi-char fill', async () => {
      expect(await run('"1" -> .pad_end(5, "ab")')).toBe('1abab');
    });

    rule('value-size.string').it(
      'halts with #INVALID_INPUT when the result would be too large to allocate',
      async () => {
        await expectHalt(() => run('"ab" -> .pad_end(10000000000)'), {
          code: 'INVALID_INPUT',
        });
      }
    );

    rule('value-size.string').it(
      'oversized pad_end halt is catchable via guard',
      async () => {
        const result = await run(
          'guard { "ab" -> .pad_end(10000000000) } ?? "recovered"'
        );
        expect(result).toBe('recovered');
      }
    );
  });

  describe('.eq', () => {
    it('returns true for equal strings', async () => {
      expect(await run('"a" -> .eq("a")')).toBe(true);
    });

    it('returns false for unequal strings', async () => {
      expect(await run('"a" -> .eq("b")')).toBe(false);
    });

    it('returns true for equal numbers', async () => {
      expect(await run('42 -> .eq(42)')).toBe(true);
    });

    it('returns false for unequal numbers', async () => {
      expect(await run('42 -> .eq(43)')).toBe(false);
    });

    it('returns true for equal booleans', async () => {
      expect(await run('true -> .eq(true)')).toBe(true);
    });

    it('halts when the operand types cannot overlap', async () => {
      await expectHalt(() => run('1 -> .eq("1")'), { code: 'TYPE_MISMATCH' });
    });

    it('follows the declared type of a union receiver', async () => {
      await expect(
        run('42 => $x:union(string, number)\n$x.eq("a")')
      ).resolves.toBe(false);
      await expect(
        run('42 => $x:union(string, number)\n$x -> .eq("a")')
      ).resolves.toBe(false);
    });
  });

  describe('.ne', () => {
    it('returns true for unequal strings', async () => {
      expect(await run('"a" -> .ne("b")')).toBe(true);
    });

    it('returns false for equal strings', async () => {
      expect(await run('"a" -> .ne("a")')).toBe(false);
    });

    it('returns true for unequal numbers', async () => {
      expect(await run('42 -> .ne(43)')).toBe(true);
    });

    it('returns false for equal numbers', async () => {
      expect(await run('42 -> .ne(42)')).toBe(false);
    });

    it('halts when the operand types cannot overlap', async () => {
      await expectHalt(() => run('1 -> .ne("1")'), { code: 'TYPE_MISMATCH' });
    });
  });

  describe('.lt', () => {
    rule('number.lt.operator').it('returns true when less than', async () => {
      expect(await run('1 -> .lt(2)')).toBe(true);
    });

    rule('number.lt.operator').it('returns false when equal', async () => {
      expect(await run('2 -> .lt(2)')).toBe(false);
    });

    rule('number.lt.operator').it(
      'returns false when greater than',
      async () => {
        expect(await run('3 -> .lt(2)')).toBe(false);
      }
    );

    rule('string.lt.operator').it(
      'compares strings lexicographically',
      async () => {
        expect(await run('"a" -> .lt("b")')).toBe(true);
      }
    );

    rule('number.lt.operator').it(
      'returns true for a number less than another number (regression)',
      async () => {
        expect(await run('3 -> .lt(5)')).toBe(true);
      }
    );

    rule('string.lt.operator').it(
      'returns true for a string less than another string (regression)',
      async () => {
        expect(await run('"a" -> .lt("b")')).toBe(true);
      }
    );

    rule('number.lt.operator').it(
      'halts with RILL-R002 comparing a number with a string',
      async () => {
        await expect(run('1 -> .lt("a")')).rejects.toThrow(
          expect.objectContaining({ errorId: 'RILL-R002' })
        );
      }
    );

    it('halts with RILL-R002 comparing a dict with a dict', async () => {
      await expect(run('dict[a: 1] -> .lt(dict[a: 1])')).rejects.toThrow(
        expect.objectContaining({ errorId: 'RILL-R002' })
      );
    });

    it('halts with RILL-R002 comparing a bool with a bool', async () => {
      await expect(run('true -> .lt(false)')).rejects.toThrow(
        expect.objectContaining({ errorId: 'RILL-R002' })
      );
    });
  });

  describe('.gt', () => {
    rule('number.gt.operator').it(
      'returns true when greater than',
      async () => {
        expect(await run('2 -> .gt(1)')).toBe(true);
      }
    );

    rule('number.gt.operator').it('returns false when equal', async () => {
      expect(await run('2 -> .gt(2)')).toBe(false);
    });

    rule('number.gt.operator').it('returns false when less than', async () => {
      expect(await run('1 -> .gt(2)')).toBe(false);
    });

    rule('string.gt.operator').it(
      'compares strings lexicographically',
      async () => {
        expect(await run('"b" -> .gt("a")')).toBe(true);
      }
    );

    rule('number.gt.operator').it(
      'halts with RILL-R002 comparing a number with a string',
      async () => {
        await expect(run('1 -> .gt("a")')).rejects.toThrow(
          expect.objectContaining({ errorId: 'RILL-R002' })
        );
      }
    );

    it('halts with RILL-R002 comparing a dict with a dict', async () => {
      await expect(run('dict[a: 1] -> .gt(dict[a: 1])')).rejects.toThrow(
        expect.objectContaining({ errorId: 'RILL-R002' })
      );
    });

    it('halts with RILL-R002 comparing a bool with a bool', async () => {
      await expect(run('true -> .gt(false)')).rejects.toThrow(
        expect.objectContaining({ errorId: 'RILL-R002' })
      );
    });
  });

  describe('.le', () => {
    rule('number.le.operator').it('returns true when less than', async () => {
      expect(await run('1 -> .le(2)')).toBe(true);
    });

    rule('number.le.operator').it('returns true when equal', async () => {
      expect(await run('2 -> .le(2)')).toBe(true);
    });

    rule('number.le.operator').it(
      'returns false when greater than',
      async () => {
        expect(await run('3 -> .le(2)')).toBe(false);
      }
    );

    rule('number.le.operator').it(
      'halts with RILL-R002 comparing a number with a string',
      async () => {
        await expect(run('1 -> .le("a")')).rejects.toThrow(
          expect.objectContaining({ errorId: 'RILL-R002' })
        );
      }
    );

    it('halts with RILL-R002 comparing a dict with a dict', async () => {
      await expect(run('dict[a: 1] -> .le(dict[a: 1])')).rejects.toThrow(
        expect.objectContaining({ errorId: 'RILL-R002' })
      );
    });

    it('halts with RILL-R002 comparing a bool with a bool', async () => {
      await expect(run('true -> .le(false)')).rejects.toThrow(
        expect.objectContaining({ errorId: 'RILL-R002' })
      );
    });
  });

  describe('.ge', () => {
    rule('number.ge.operator').it(
      'returns true when greater than',
      async () => {
        expect(await run('3 -> .ge(2)')).toBe(true);
      }
    );

    rule('number.ge.operator').it('returns true when equal', async () => {
      expect(await run('2 -> .ge(2)')).toBe(true);
    });

    rule('number.ge.operator').it('returns false when less than', async () => {
      expect(await run('1 -> .ge(2)')).toBe(false);
    });

    rule('number.ge.operator').it(
      'halts with RILL-R002 comparing a number with a string',
      async () => {
        await expect(run('1 -> .ge("a")')).rejects.toThrow(
          expect.objectContaining({ errorId: 'RILL-R002' })
        );
      }
    );

    it('halts with RILL-R002 comparing a dict with a dict', async () => {
      await expect(run('dict[a: 1] -> .ge(dict[a: 1])')).rejects.toThrow(
        expect.objectContaining({ errorId: 'RILL-R002' })
      );
    });

    it('halts with RILL-R002 comparing a bool with a bool', async () => {
      await expect(run('true -> .ge(false)')).rejects.toThrow(
        expect.objectContaining({ errorId: 'RILL-R002' })
      );
    });
  });

  describe('.head / .tail / .at bounds and empty checks', () => {
    rule('list.head.empty').it(
      '.head on an empty list halts past guard',
      async () => {
        await expectHalt(() => run('guard { list[] -> .head }'), {
          code: 'RILL_R002',
          messagePattern: 'Cannot get head of empty list',
        });
      }
    );

    rule('string.head.empty').it(
      '.head on an empty string halts past guard',
      async () => {
        await expectHalt(() => run('guard { "" -> .head }'), {
          code: 'RILL_R002',
          messagePattern: 'Cannot get head of empty string',
        });
      }
    );

    rule('list.tail.empty').it(
      '.tail on an empty list halts past guard',
      async () => {
        await expectHalt(() => run('guard { list[] -> .tail }'), {
          code: 'RILL_R002',
          messagePattern: 'Cannot get tail of empty list',
        });
      }
    );

    rule('string.tail.empty').it(
      '.tail on an empty string halts past guard',
      async () => {
        await expectHalt(() => run('guard { "" -> .tail }'), {
          code: 'RILL_R002',
          messagePattern: 'Cannot get tail of empty string',
        });
      }
    );

    it('.at out of bounds on a list halts past guard', async () => {
      await expectHalt(() => run('guard { list[1,2,3] -> .at(3) }'), {
        code: 'RILL_R009',
        messagePattern: 'List index out of bounds: 3',
      });
    });

    it('.at out of bounds on a string halts past guard', async () => {
      await expectHalt(() => run('guard { "abc" -> .at(3) }'), {
        code: 'RILL_R009',
        messagePattern: 'String index out of bounds: 3',
      });
    });

    it('.at with a fractional index halts past guard', async () => {
      await expectHalt(() => run('guard { list[1] -> .at(1.5) }'), {
        code: 'INVALID_INPUT',
        messagePattern: '1.5',
      });
    });

    it('.at out of bounds falls back to the default via ??', async () => {
      expect(await run('list[1,2,3] -> .at(9) ?? 0')).toBe(0);
    });

    rule('list.head.empty').it(
      '.head on an empty list halts uncaught with the expected message',
      async () => {
        await expect(run('list[] -> .head')).rejects.toThrow(
          expect.objectContaining({
            errorId: 'RILL-R002',
            rawMessage: 'Cannot get head of empty list',
          })
        );
      }
    );

    rule('list.tail.empty').it(
      '.tail on an empty list halts uncaught with the expected message',
      async () => {
        await expect(run('list[] -> .tail')).rejects.toThrow(
          expect.objectContaining({
            errorId: 'RILL-R002',
            rawMessage: 'Cannot get tail of empty list',
          })
        );
      }
    );

    it('.at out of bounds on a list halts uncaught with the expected message', async () => {
      await expect(run('list[1,2,3] -> .at(3)')).rejects.toThrow(
        expect.objectContaining({
          errorId: 'RILL-R009',
          rawMessage: 'List index out of bounds: 3',
        })
      );
    });
  });
});

describe('Rill Runtime: method script mistakes escape guard', () => {
  const vector = createVector(new Float32Array([1, 0]), 'test');

  it.each([
    {
      name: '.first on a number',
      source: 'guard { 5 -> .first() }',
      code: 'RILL_R003',
      message: 'first',
    },
    {
      name: 'an ordered comparison of mixed kinds',
      source: 'guard { "a" -> .lt(1) }',
      code: 'RILL_R002',
      message: 'Cannot compare string with number using .lt',
    },
    {
      name: '.similarity with a non-vector argument',
      source: 'guard { $v -> .similarity(1) }',
      code: 'TYPE_MISMATCH',
      message: 'expected vector, got number',
    },
    {
      name: '.dot with a non-vector argument',
      source: 'guard { $v -> .dot(1) }',
      code: 'TYPE_MISMATCH',
      message: 'expected vector, got number',
    },
    {
      name: '.distance with a non-vector argument',
      source: 'guard { $v -> .distance(1) }',
      code: 'TYPE_MISMATCH',
      message: 'expected vector, got number',
    },
    {
      name: 'a non-positive filter concurrency',
      source: 'guard { list[1] -> filter({ true }, dict[concurrency: 0]) }',
      code: 'INVALID_INPUT',
      message: 'filter: options.concurrency must be a positive integer',
    },
    {
      name: 'an unknown filter option',
      source: 'guard { list[1] -> filter({ true }, dict[other: 1]) }',
      code: 'INVALID_INPUT',
      message: "filter: unknown option 'other'",
    },
  ])('halts past guard for $name', async ({ source, code, message }) => {
    await expectHalt(() => run(source, { variables: { v: vector } }), {
      code,
      messagePattern: message,
    });
  });
});
