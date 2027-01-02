/**
 * Parser Extension: Variable Parsing
 * Variables and access chains
 */

import { Parser } from './parser.js';
import type {
  ExistenceCheck,
  FieldAccess,
  PropertyAccess,
  BodyNode,
  SourceLocation,
  VariableNode,
} from '../types.js';
import { TOKEN_TYPES } from '../types.js';
import {
  check,
  advance,
  expect,
  current,
  previous,
  makeSpan,
  skipNewlines,
  skipNewlinesIfFollowedBy,
} from './state.js';
import { isMethodCallWithArgs, expectVariableName } from './helpers.js';
import { parseScriptTypeRef } from './parser-types.js';
import { ERROR_IDS } from '../error-registry.js';
import { ParseError } from '../error-classes.js';

// Declaration merging to add methods to Parser interface
declare module './parser.js' {
  interface Parser {
    parseVariable(): VariableNode;
    makeVariableWithAccess(
      name: string | null,
      isPipeVar: boolean,
      start: SourceLocation
    ): VariableNode;
    parseAccessChain(): {
      accessChain: PropertyAccess[];
      existenceCheck: ExistenceCheck | null;
    };
    parseFieldAccessElement(
      isExistenceCheck: boolean | undefined,
      dotStart: SourceLocation
    ): FieldAccess | null;
    parseExistenceAccess(dotStart: SourceLocation): PropertyAccess;
    parseDefaultValue(): BodyNode;
  }
}

export function removedSelectorError(
  form: '.(' | '.{' | '.?(' | '.?{',
  at: SourceLocation
): ParseError {
  return new ParseError(
    ERROR_IDS.RILL_P012,
    `Syntax removed: '${form}' selector removed; use $c[expr] to select, or $c.?[expr] to probe`,
    at
  );
}

// ============================================================
// VARIABLE PARSING
// ============================================================

Parser.prototype.parseVariable = function (this: Parser): VariableNode {
  const start = current(this.state).span.start;

  if (check(this.state, TOKEN_TYPES.PIPE_VAR)) {
    advance(this.state);
    return this.makeVariableWithAccess(null, true, start);
  }

  const dollarToken = expect(this.state, TOKEN_TYPES.DOLLAR, 'Expected $');

  if (dollarToken.value === '$@') {
    return this.makeVariableWithAccess('@', false, start);
  }

  // Handle $ followed by access chain (no name): $[0], $.field
  if (
    check(this.state, TOKEN_TYPES.LBRACKET) ||
    check(this.state, TOKEN_TYPES.DOT) ||
    check(this.state, TOKEN_TYPES.DOT_QUESTION)
  ) {
    return this.makeVariableWithAccess(null, true, start);
  }

  const nameToken = expectVariableName(this.state, 'Expected variable name');

  return this.makeVariableWithAccess(nameToken.value, false, start);
};

Parser.prototype.makeVariableWithAccess = function (
  this: Parser,
  name: string | null,
  isPipeVar: boolean,
  start: SourceLocation
): VariableNode {
  const { accessChain, existenceCheck } = this.parseAccessChain();

  // The last token consumed by parseAccessChain (or, when the chain is
  // empty, the name/$ token already consumed by the caller) anchors the
  // end of the variable's span.
  const end = previous(this.state).span.end;

  // Task 1.4: `.?` and `??` may now compose. Consume the default when
  // present; the evaluator treats vacancy from the existence check as the
  // trigger for the default value.
  let defaultValue: BodyNode | null = null;
  if (check(this.state, TOKEN_TYPES.NULLISH_COALESCE)) {
    advance(this.state);
    defaultValue = this.parseDefaultValue();
  }

  return {
    type: 'Variable',
    name,
    isPipeVar,
    accessChain,
    defaultValue,
    existenceCheck,
    span: makeSpan(start, end),
  };
};

Parser.prototype.parseAccessChain = function (this: Parser): {
  accessChain: PropertyAccess[];
  existenceCheck: ExistenceCheck | null;
} {
  const accessChain: PropertyAccess[] = [];
  let existenceCheck: ExistenceCheck | null = null;

  skipNewlinesIfFollowedBy(this.state, TOKEN_TYPES.DOT);
  skipNewlinesIfFollowedBy(this.state, TOKEN_TYPES.DOT_QUESTION);

  while (
    check(
      this.state,
      TOKEN_TYPES.DOT,
      TOKEN_TYPES.DOT_QUESTION,
      TOKEN_TYPES.LBRACKET
    )
  ) {
    if (
      check(this.state, TOKEN_TYPES.DOT) &&
      isMethodCallWithArgs(this.state)
    ) {
      break;
    }

    if (check(this.state, TOKEN_TYPES.LBRACKET)) {
      const openBracket = advance(this.state);
      const expression = this.parsePipeChain();
      const closeBracket = expect(
        this.state,
        TOKEN_TYPES.RBRACKET,
        'Expected ] after index expression',
        ERROR_IDS.RILL_P005
      );
      const span = makeSpan(openBracket.span.start, closeBracket.span.end);
      accessChain.push({ accessKind: 'bracket', expression, span });
      skipNewlinesIfFollowedBy(this.state, TOKEN_TYPES.DOT);
      skipNewlinesIfFollowedBy(this.state, TOKEN_TYPES.DOT_QUESTION);
      continue;
    }

    if (check(this.state, TOKEN_TYPES.DOT_QUESTION)) {
      const dotToken = advance(this.state);
      const finalAccess = this.parseExistenceAccess(dotToken.span.start);

      let typeRef: ExistenceCheck['typeRef'] = null;
      if (check(this.state, TOKEN_TYPES.AMPERSAND)) {
        advance(this.state);
        typeRef = parseScriptTypeRef(this);
      }

      existenceCheck = { finalAccess, typeRef };
      break;
    }

    const dotToken = advance(this.state);
    skipNewlines(this.state);

    const access = this.parseFieldAccessElement(false, dotToken.span.start);
    if (!access) {
      throw new ParseError(
        ERROR_IDS.RILL_P006,
        "Expected field name after '.'",
        dotToken.span.start
      );
    }
    accessChain.push(access);
    skipNewlinesIfFollowedBy(this.state, TOKEN_TYPES.DOT);
    skipNewlinesIfFollowedBy(this.state, TOKEN_TYPES.DOT_QUESTION);
  }

  return { accessChain, existenceCheck };
};

Parser.prototype.parseFieldAccessElement = function (
  this: Parser,
  isExistenceCheck: boolean | undefined,
  dotStart: SourceLocation
): FieldAccess | null {
  // Handle .$variable (variable key access)
  if (check(this.state, TOKEN_TYPES.DOLLAR)) {
    advance(this.state);
    const errorMsg =
      isExistenceCheck === true
        ? 'Expected variable name after .?$'
        : 'Expected variable name after .$';
    const nameToken = expectVariableName(this.state, errorMsg);
    return {
      kind: 'variable',
      variableName: nameToken.value,
      span: makeSpan(dotStart, nameToken.span.end),
    };
  }

  // Handle .$ (pipe variable as key)
  if (check(this.state, TOKEN_TYPES.PIPE_VAR)) {
    const pipeVarToken = advance(this.state);
    return {
      kind: 'variable',
      variableName: null,
      span: makeSpan(dotStart, pipeVarToken.span.end),
    };
  }

  if (check(this.state, TOKEN_TYPES.CARET)) {
    advance(this.state);
    const keyToken = expect(
      this.state,
      TOKEN_TYPES.IDENTIFIER,
      'Expected annotation key after .^'
    );
    return { kind: 'annotation', key: keyToken.value };
  }

  if (check(this.state, TOKEN_TYPES.LPAREN, TOKEN_TYPES.LBRACE)) {
    throw removedSelectorError(
      check(this.state, TOKEN_TYPES.LPAREN) ? '.(' : '.{',
      dotStart
    );
  }

  if (check(this.state, TOKEN_TYPES.IDENTIFIER, TOKEN_TYPES.METHOD_NAME)) {
    const fieldToken = advance(this.state);
    return {
      kind: 'literal',
      field: fieldToken.value,
      span: makeSpan(dotStart, fieldToken.span.end),
    };
  }

  return null;
};

/**
 * Parse the element after `.?`: a bracket selector `[expr]` (a computed
 * probe, producing a BracketAccess) or any dot-form field element. Every `.?`
 * needs one, so a missing element is a parse error.
 */
Parser.prototype.parseExistenceAccess = function (
  this: Parser,
  dotStart: SourceLocation
): PropertyAccess {
  if (check(this.state, TOKEN_TYPES.LBRACKET)) {
    const openBracket = advance(this.state);
    const expression = this.parsePipeChain();
    const closeBracket = expect(
      this.state,
      TOKEN_TYPES.RBRACKET,
      'Expected ] after index expression',
      ERROR_IDS.RILL_P005
    );
    return {
      accessKind: 'bracket',
      expression,
      span: makeSpan(openBracket.span.start, closeBracket.span.end),
    };
  }
  if (check(this.state, TOKEN_TYPES.LPAREN, TOKEN_TYPES.LBRACE)) {
    throw removedSelectorError(
      check(this.state, TOKEN_TYPES.LPAREN) ? '.?(' : '.?{',
      dotStart
    );
  }
  const access = this.parseFieldAccessElement(true, dotStart);
  if (!access) {
    throw new ParseError(
      ERROR_IDS.RILL_P006,
      "Expected field name after '.?'",
      dotStart
    );
  }
  return access;
};

Parser.prototype.parseDefaultValue = function (this: Parser): BodyNode {
  if (check(this.state, TOKEN_TYPES.LBRACE)) {
    return this.parseBlock();
  }

  return this.parsePipeChain();
};
