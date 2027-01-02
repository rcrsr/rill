/**
 * `guard{` is lexed as one compound token that already consumes the opening
 * brace. The parser must treat it the same as the spaced `guard {` form, and
 * the other keyword-brace forms with an option list must keep parsing.
 */

import { describe, expect, it } from 'vitest';
import { parse, ParseError } from '@rcrsr/rill';
import { getFirstPrimary } from '../helpers/ast.js';
import { run } from '../helpers/runtime.js';

function parseGuard(src: string) {
  const primary = getFirstPrimary(parse(src));
  if (primary.type !== 'GuardBlock') {
    throw new Error(`expected GuardBlock, got ${primary.type}`);
  }
  return primary;
}

function parseErrorId(src: string): string {
  let caught: unknown;
  try {
    parse(src);
  } catch (e) {
    caught = e;
  }
  expect(caught).toBeInstanceOf(ParseError);
  return (caught as ParseError).errorId;
}

describe('guard{ compound token', () => {
  it.each([['guard{ 1 }'], ['guard{1}'], ['guard{\n 1\n}'], ['guard { 1 }']])(
    'parses %j as a GuardBlock with one statement',
    (src) => {
      const node = parseGuard(src);
      expect(node.body.statements).toHaveLength(1);
      expect(node.body.span.start.offset).toBe(src.indexOf('{'));
    }
  );

  it('produces the same body statements as the spaced form', () => {
    const tight = parseGuard('guard{ 1 }');
    const spaced = parseGuard('guard { 1 }');
    expect(tight.body.statements).toHaveLength(spaced.body.statements.length);
    expect(tight.body.statements[0]?.type).toBe(
      spaced.body.statements[0]?.type
    );
  });

  it('rejects an empty body with RILL-P004 like the spaced form', () => {
    expect(parseErrorId('guard{}')).toBe('RILL-P004');
    expect(parseErrorId('guard {}')).toBe('RILL-P004');
  });

  it('rejects an unterminated body with RILL-P001 like the spaced form', () => {
    expect(parseErrorId('guard{ 1')).toBe('RILL-P001');
    expect(parseErrorId('guard { 1')).toBe('RILL-P001');
  });

  it('returns the body value at runtime', async () => {
    expect(await run('guard{ 1 }')).toBe(1);
  });

  it('recovers a catchable halt inside the body like the spaced form', async () => {
    const tight = await run('guard{ "a" -> number } => $r\n$r.!');
    const spaced = await run('guard { "a" -> number } => $r\n$r.!');
    expect(tight).toBe(true);
    expect(spaced).toBe(true);
  });
});

describe('keyword blocks with an option list and no space before {', () => {
  it.each([
    ['retry(attempts: 2){ 1 }'],
    ['guard(on: list[#RILL_R005]){ 1 }'],
    ['guard(on: #RILL_R005){ 1 }'],
    ['retry(attempts: 2, on: #TIMEOUT){ 1 }'],
    ['pass(ignore_halts: true){ 1 }'],
    ['timeout(total: duration("1d")){ 1 }'],
    ['do(limit: 3){ 1 } while ($ < 0)'],
  ])('parses %j', (src) => {
    expect(() => parse(src)).not.toThrow();
  });
});

describe('options on the guard and retry nodes', () => {
  it('holds no options for guard { }', () => {
    expect(parseGuard('guard { 1 }').options).toBeNull();
    expect(parseGuard('guard{ 1 }').options).toBeNull();
  });

  it('holds the written options dict for guard(on: ...)', () => {
    const node = parseGuard('guard(on: #TIMEOUT) { 1 }');
    expect(node.options?.entries.map((entry) => entry.key)).toEqual(['on']);
  });

  it('holds the written options dict for retry, in written order', () => {
    const primary = getFirstPrimary(
      parse('retry(on: #TIMEOUT, attempts: 2) { 1 }')
    );
    if (primary.type !== 'RetryBlock') throw new Error('expected RetryBlock');
    expect(primary.options?.entries.map((entry) => entry.key)).toEqual([
      'on',
      'attempts',
    ]);
  });

  it('keeps a spread as an entry of the options dict', () => {
    const node = parseGuard('guard(...$p) { 1 }');
    expect(node.options?.entries).toHaveLength(1);
    expect(node.options?.entries[0]?.key).toBe('...');
  });
});

describe('on: option validation', () => {
  it.each([['guard(on: list[]){ 1 }'], ['guard(on: #NOT_A_CODE){ 1 }']])(
    'rejects %j with RILL-P004',
    (src) => {
      expect(parseErrorId(src)).toBe('RILL-P004');
    }
  );
});
