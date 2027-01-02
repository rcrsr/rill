/**
 * Error Registry
 * Central error definition registry with template rendering and help URL generation.
 */

// ============================================================
// ERROR CATEGORIES AND SEVERITY
// ============================================================

/** Error category determining error ID prefix */
export type ErrorCategory = 'lexer' | 'parse' | 'runtime' | 'check';

/** Error severity level */
export type ErrorSeverity = 'error' | 'warning';

/**
 * Example demonstrating an error condition.
 * Used in error documentation to show common scenarios.
 */
export interface ErrorExample {
  /** Description of the example scenario (max 100 characters) */
  readonly description: string;
  /** Example code demonstrating the error (max 500 characters) */
  readonly code: string;
}

// ============================================================
// ERROR ID REGISTRY (single source of truth)
// ============================================================

/**
 * Canonical hyphen-form error IDs. Used as registry keys and surfaced in
 * formatted error messages. Keys are the underscore "atom" form.
 *
 * Conversion:
 *  - Hyphen form  (registry key, user-facing): `ERROR_IDS.RILL_R003 === 'RILL-R003'`
 *  - Atom form    (rill atom code, e.g. `:rill_r003`): `ERROR_ATOMS[ERROR_IDS.RILL_R003] === 'RILL_R003'`
 *
 * Add a new ID by adding a key here AND a corresponding entry in
 * `ERROR_DEFINITIONS`. Both sides are validated at module load.
 */
export const ERROR_IDS = {
  RILL_L001: 'RILL-L001',
  RILL_L002: 'RILL-L002',
  RILL_L003: 'RILL-L003',
  RILL_L004: 'RILL-L004',
  RILL_L005: 'RILL-L005',
  RILL_P001: 'RILL-P001',
  RILL_P002: 'RILL-P002',
  RILL_P003: 'RILL-P003',
  RILL_P004: 'RILL-P004',
  RILL_P005: 'RILL-P005',
  RILL_P006: 'RILL-P006',
  RILL_P007: 'RILL-P007',
  RILL_P008: 'RILL-P008',
  RILL_P009: 'RILL-P009',
  RILL_P010: 'RILL-P010',
  RILL_P011: 'RILL-P011',
  RILL_P012: 'RILL-P012',
  RILL_P014: 'RILL-P014',
  RILL_P015: 'RILL-P015',
  RILL_P020: 'RILL-P020',
  RILL_P021: 'RILL-P021',
  RILL_P022: 'RILL-P022',
  RILL_P023: 'RILL-P023',
  RILL_P024: 'RILL-P024',
  RILL_P025: 'RILL-P025',
  RILL_P026: 'RILL-P026',
  RILL_P027: 'RILL-P027',
  RILL_P028: 'RILL-P028',
  RILL_P029: 'RILL-P029',
  RILL_P030: 'RILL-P030',
  RILL_P031: 'RILL-P031',
  RILL_R001: 'RILL-R001',
  RILL_R002: 'RILL-R002',
  RILL_R003: 'RILL-R003',
  RILL_R005: 'RILL-R005',
  RILL_R006: 'RILL-R006',
  RILL_R007: 'RILL-R007',
  RILL_R008: 'RILL-R008',
  RILL_R009: 'RILL-R009',
  RILL_R010: 'RILL-R010',
  RILL_R011: 'RILL-R011',
  RILL_R012: 'RILL-R012',
  RILL_R013: 'RILL-R013',
  RILL_R014: 'RILL-R014',
  RILL_R015: 'RILL-R015',
  RILL_R016: 'RILL-R016',
  RILL_R017: 'RILL-R017',
  RILL_R018: 'RILL-R018',
  RILL_R019: 'RILL-R019',
  RILL_R020: 'RILL-R020',
  RILL_R021: 'RILL-R021',
  RILL_R022: 'RILL-R022',
  RILL_R023: 'RILL-R023',
  RILL_R024: 'RILL-R024',
  RILL_R025: 'RILL-R025',
  RILL_R026: 'RILL-R026',
  RILL_R027: 'RILL-R027',
  RILL_R028: 'RILL-R028',
  RILL_R029: 'RILL-R029',
  RILL_R030: 'RILL-R030',
  RILL_R031: 'RILL-R031',
  RILL_R032: 'RILL-R032',
  RILL_R033: 'RILL-R033',
  RILL_R034: 'RILL-R034',
  RILL_R035: 'RILL-R035',
  RILL_R036: 'RILL-R036',
  RILL_R037: 'RILL-R037',
  RILL_R038: 'RILL-R038',
  RILL_R039: 'RILL-R039',
  RILL_R040: 'RILL-R040',
  RILL_R041: 'RILL-R041',
  RILL_R042: 'RILL-R042',
  RILL_R043: 'RILL-R043',
  RILL_R044: 'RILL-R044',
  RILL_R045: 'RILL-R045',
  RILL_R050: 'RILL-R050',
  RILL_R051: 'RILL-R051',
  RILL_R052: 'RILL-R052',
  RILL_R053: 'RILL-R053',
  RILL_R054: 'RILL-R054',
  RILL_R055: 'RILL-R055',
  RILL_R056: 'RILL-R056',
  RILL_R057: 'RILL-R057',
  RILL_R058: 'RILL-R058',
  RILL_R059: 'RILL-R059',
  RILL_R060: 'RILL-R060',
  RILL_R061: 'RILL-R061',
  RILL_R062: 'RILL-R062',
  RILL_R063: 'RILL-R063',
  RILL_R064: 'RILL-R064',
  RILL_R065: 'RILL-R065',
  RILL_R066: 'RILL-R066',
  RILL_R067: 'RILL-R067',
  RILL_R068: 'RILL-R068',
  RILL_R069: 'RILL-R069',
  RILL_R070: 'RILL-R070',
  RILL_R071: 'RILL-R071',
  RILL_R072: 'RILL-R072',
  RILL_R073: 'RILL-R073',
  RILL_R074: 'RILL-R074',
  RILL_R075: 'RILL-R075',
  RILL_R076: 'RILL-R076',
  RILL_R077: 'RILL-R077',
  RILL_R078: 'RILL-R078',
  RILL_R079: 'RILL-R079',
  RILL_R080: 'RILL-R080',
  RILL_R081: 'RILL-R081',
  RILL_R082: 'RILL-R082',
  RILL_R083: 'RILL-R083',
  RILL_R084: 'RILL-R084',
  RILL_R085: 'RILL-R085',
  RILL_R086: 'RILL-R086',
  RILL_R087: 'RILL-R087',
  RILL_R088: 'RILL-R088',
  RILL_R089: 'RILL-R089',
  RILL_R090: 'RILL-R090',
  RILL_R091: 'RILL-R091',
  RILL_C001: 'RILL-C001',
  RILL_C002: 'RILL-C002',
  RILL_C003: 'RILL-C003',
  RILL_C004: 'RILL-C004',
} as const;

/** Hyphen-form error ID (e.g. `'RILL-R003'`). */
export type ErrorId = (typeof ERROR_IDS)[keyof typeof ERROR_IDS];

/** Underscore atom-form error code (e.g. `'RILL_R003'`). */
type ErrorAtom = keyof typeof ERROR_IDS;

/** Hyphen-form -> underscore atom-form map (`ERROR_ATOMS[ERROR_IDS.RILL_R003] === 'RILL_R003'`). */
export const ERROR_ATOMS: Readonly<Record<ErrorId, ErrorAtom>> =
  Object.freeze(buildErrorAtoms());

function isErrorAtom(key: string): key is ErrorAtom {
  return Object.hasOwn(ERROR_IDS, key);
}

function findMissingAtomId(
  map: Partial<Record<ErrorId, ErrorAtom>>
): ErrorId | undefined {
  for (const key of Object.keys(ERROR_IDS)) {
    if (isErrorAtom(key) && !Object.hasOwn(map, ERROR_IDS[key])) {
      return ERROR_IDS[key];
    }
  }
  return undefined;
}

function isCompleteAtomMap(
  map: Partial<Record<ErrorId, ErrorAtom>>
): map is Record<ErrorId, ErrorAtom> {
  return findMissingAtomId(map) === undefined;
}

/** Invert ERROR_IDS; throws at module load if any ID lacks an atom. */
function buildErrorAtoms(): Record<ErrorId, ErrorAtom> {
  const partial: Partial<Record<ErrorId, ErrorAtom>> = {};
  for (const key of Object.keys(ERROR_IDS)) {
    if (isErrorAtom(key)) partial[ERROR_IDS[key]] = key;
  }
  if (!isCompleteAtomMap(partial)) {
    throw new Error(
      `ERROR_ATOMS is missing an entry for registered error ID ${String(findMissingAtomId(partial))}`
    );
  }
  return partial;
}

/** Error registry entry containing all metadata for a single error condition */
export interface ErrorDefinition {
  /** Format: RILL-{category}{3-digit} (e.g., RILL-R001) */
  readonly errorId: ErrorId;
  /** Error category (determines ID prefix) */
  readonly category: ErrorCategory;
  /** Severity level (defaults to 'error' when omitted) */
  readonly severity?: ErrorSeverity | undefined;
  /** Human-readable description (max 50 characters) */
  readonly description: string;
  /** Message template with {placeholder} syntax */
  readonly messageTemplate: string;
  /** What causes this error (max 200 characters) */
  readonly cause?: string | undefined;
  /** How to resolve this error (max 300 characters) */
  readonly resolution?: string | undefined;
  /** Example scenarios demonstrating this error (max 3 entries) */
  readonly examples?: ErrorExample[] | undefined;
}

// ============================================================
// ERROR REGISTRY
// ============================================================

/**
 * Central registry for all error definitions with O(1) lookup.
 * Immutable after initialization.
 */
export interface ErrorRegistry {
  get(errorId: string): ErrorDefinition | undefined;
  has(errorId: string): boolean;
  readonly size: number;
  entries(): IterableIterator<[string, ErrorDefinition]>;
}

/** Maps the ID letter (`RILL-{letter}###`) to the category it must declare */
const CATEGORY_LETTER_MAP: Record<string, ErrorCategory> = {
  L: 'lexer',
  P: 'parse',
  R: 'runtime',
  C: 'check',
};

export class ErrorRegistryImpl implements ErrorRegistry {
  private readonly byId: ReadonlyMap<string, ErrorDefinition>;

  constructor(definitions: ErrorDefinition[]) {
    const idMap = new Map<string, ErrorDefinition>();

    for (const def of definitions) {
      if (idMap.has(def.errorId)) {
        throw new Error(
          `ErrorRegistry: duplicate definition for ${def.errorId}`
        );
      }

      const categoryLetter = def.errorId[5] ?? '';
      const expectedCategory = CATEGORY_LETTER_MAP[categoryLetter];
      if (expectedCategory === undefined) {
        throw new Error(
          `ErrorRegistry: ${def.errorId} has an unrecognized category letter '${categoryLetter}'`
        );
      }
      if (def.category !== expectedCategory) {
        throw new Error(
          `ErrorRegistry: ${def.errorId} declares category '${def.category}' ` +
            `but its ID letter '${categoryLetter}' implies '${expectedCategory}'`
        );
      }

      idMap.set(def.errorId, def);
    }

    const declared = new Set(Object.values(ERROR_IDS) as string[]);
    const defined = new Set(idMap.keys());
    const missingDefs = [...declared].filter((id) => !defined.has(id));
    const orphanDefs = [...defined].filter((id) => !declared.has(id));
    if (missingDefs.length > 0 || orphanDefs.length > 0) {
      throw new Error(
        `ErrorRegistry: ERROR_IDS and ERROR_DEFINITIONS diverge` +
          (missingDefs.length > 0
            ? ` (missing definitions: ${missingDefs.join(', ')})`
            : '') +
          (orphanDefs.length > 0
            ? ` (orphan definitions: ${orphanDefs.join(', ')})`
            : '')
      );
    }

    this.byId = idMap;
  }

  get(errorId: string): ErrorDefinition | undefined {
    return this.byId.get(errorId);
  }

  has(errorId: string): boolean {
    return this.byId.has(errorId);
  }

  get size(): number {
    return this.byId.size;
  }

  entries(): IterableIterator<[string, ErrorDefinition]> {
    return this.byId.entries();
  }
}

/** All error definitions indexed by error ID */
const ERROR_DEFINITIONS: ErrorDefinition[] = [
  // Lexer Errors (RILL-L0xx)
  {
    errorId: ERROR_IDS.RILL_L001,
    category: 'lexer',
    description: 'Unterminated string literal',
    messageTemplate: 'Unterminated string literal at {location}',
    cause:
      'String opened with quote but never closed before end of line or file.',
    resolution:
      'Add closing quote to complete the string, or use multiline strings with triple quotes (""") for multi-line content.',
    examples: [
      {
        description: 'Missing closing quote on single line',
        code: '"hello',
      },
      {
        description: 'Newline inside single-quoted string',
        code: '"hello\nworld"',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_L002,
    category: 'lexer',
    description: 'Invalid character',
    messageTemplate: 'Invalid character {char} at {location}',
    cause: 'Character not recognized by the lexer (not part of Rill syntax).',
    resolution:
      'Remove or replace the invalid character. Common causes: unicode characters in identifiers, unsupported operators, or copy-paste artifacts.',
    examples: [
      {
        description: 'Unicode character in code',
        code: '$x → "value"  # → is not valid, use ->',
      },
      {
        description: 'Backtick instead of quote',
        code: '`hello`  # Use "hello" instead',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_L003,
    category: 'lexer',
    description: 'Invalid number format',
    messageTemplate: 'Invalid number format: {value}',
    cause:
      'A number literal is followed by an exponent (1e3), a radix prefix (0x10), a digit separator (1_000), or identifier characters (12abc), or a digit follows the $ sigil ($1).',
    resolution:
      'Write numbers as plain integers (123) or decimals (1.5). Exponent, radix-prefix, and digit-separator forms are not supported, a number cannot run straight into identifier characters, and a variable name after $ must start with a letter or _.',
    examples: [
      {
        description: 'Digit separator underscore',
        code: '1_000',
      },
      {
        description: 'Identifier characters directly after a number',
        code: '12abc',
      },
      {
        description: 'Digit directly after the $ sigil',
        code: '$1',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_L004,
    category: 'lexer',
    description: 'Unterminated multiline string',
    messageTemplate: 'Unterminated multiline string starting at {location}',
    cause: 'Multiline string opened with triple quotes (""") but never closed.',
    resolution:
      'Add closing triple quotes (""") to complete the multiline string.',
    examples: [
      {
        description: 'Missing closing triple quotes',
        code: '"""hello\nworld',
      },
      {
        description: 'Only two closing quotes instead of three',
        code: '"""content""',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_L005,
    category: 'lexer',
    description: 'Invalid escape sequence',
    messageTemplate: 'Invalid escape sequence {sequence} at {location}',
    cause: 'Backslash followed by unsupported character in string literal.',
    resolution:
      'Use valid escape sequences: \\n (newline), \\t (tab), \\\\ (backslash), \\" (quote), \\{ (brace). For literal backslash, use \\\\.',
    examples: [
      {
        description: 'Invalid escape character',
        code: '"hello\\xworld"  # \\x not supported',
      },
      {
        description: 'Incomplete escape at end',
        code: '"path\\',
      },
    ],
  },

  // Parse Errors (RILL-P0xx)
  {
    errorId: ERROR_IDS.RILL_P001,
    category: 'parse',
    description: 'Unexpected token',
    messageTemplate: 'Unexpected token {token}, expected {expected}',
    cause: 'Token appears in invalid position according to grammar rules.',
    resolution:
      'Check syntax at the indicated position. Common causes: missing operators, mismatched delimiters, or keywords in wrong context.',
    examples: [
      {
        description: 'Doubled pipe operator',
        code: '"hello" -> -> "world"',
      },
      {
        description: 'Statement starting with operator',
        code: '-> "value"  # Missing left side',
      },
      {
        description: 'Unexpected closing brace',
        code: '{ "value" }}  # Extra closing brace',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_P002,
    category: 'parse',
    description: 'Unexpected end of input',
    messageTemplate: 'Unexpected end of input, expected {expected}',
    cause:
      'File or block ended while parser expected more tokens (incomplete expression or statement).',
    resolution:
      'Complete the incomplete construct. Common causes: unclosed blocks, incomplete pipe chains, or missing expression after operator.',
    examples: [
      {
        description: 'error statement with no message inside a block',
        code: '{ error }',
      },
      {
        description: 'error statement with no message in a function body',
        code: 'fn { error }',
      },
      {
        description: 'Error statement with no message',
        code: 'error',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_P003,
    category: 'parse',
    description: 'Invalid type annotation',
    messageTemplate: 'Invalid type annotation: {type}',
    cause:
      'Type name not recognized. Rill supports: string, number, bool, fn, list, dict, tuple.',
    resolution:
      'Use valid type name from supported set. Check spelling and casing (types are lowercase).',
    examples: [
      {
        description: 'Uppercase type name',
        code: '"a" => $x:String  # Use "string" not "String"',
      },
      {
        description: 'Invalid type name',
        code: '"a" => $x:int  # Use "number" for all numeric types',
      },
      {
        description: 'Bare union without members',
        code: '"a" -> :union  # Write union(string, number)',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_P004,
    category: 'parse',
    description: 'Invalid expression',
    messageTemplate: 'Invalid expression: {details}',
    cause:
      'Expression structure violates grammar rules or contains unsupported constructs.',
    resolution:
      'Check expression syntax. Common causes: invalid operator combinations, malformed literals, or unsupported language features.',
    examples: [
      {
        description: 'Negation with no operand',
        code: '$x -> !',
      },
      {
        description: 'Post-loop body without a trailing while',
        code: '0 -> do { $ + 1 }',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_P005,
    category: 'parse',
    description: 'Missing delimiter',
    messageTemplate: 'Missing {delimiter}, found {found}',
    cause:
      'Expected closing delimiter (parenthesis, bracket, brace) not found.',
    resolution:
      'Add the missing delimiter. Check for proper nesting and matching pairs.',
    examples: [
      {
        description: 'Missing closing parenthesis',
        code: 'func($a, $b',
      },
      {
        description: 'Missing closing bracket in a list',
        code: 'list[1, 2, 3',
      },
      {
        description: 'Mismatched delimiters',
        code: 'list[1, 2}  # Opened with [ but closed with }',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_P006,
    category: 'parse',
    description: 'Invalid syntax in context',
    messageTemplate: '{message}',
    cause:
      'A syntactic construct was used in a context where it is not allowed.',
    resolution: 'Check that the construct is used in the correct context.',
    examples: [
      {
        description: 'Spread in unsupported position',
        code: '$x.method(...$args)  # spread not supported in method calls',
      },
      {
        description: 'yield outside stream function',
        code: 'fn(x) { yield }  # yield requires :stream() return type',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_P007,
    category: 'parse',
    description: 'Keyword not adjacent to opener, or extra spread',
    messageTemplate:
      "keyword and bracket must be adjacent; found whitespace before '{bracket}'",
    cause:
      "The angle-opener keywords use<, destruct< and slice< must be written with '<' immediately following, no whitespace allowed. A second spread argument (...) in one argument list also raises this error.",
    resolution:
      "Remove the whitespace between the keyword and '<'. Write 'use<ext:app>' not 'use <ext:app>'. Pass at most one spread argument per call.",
    examples: [
      {
        description: 'use with whitespace before <',
        code: 'use <ext:app> => $app  # Error: use use<ext:app>',
      },
      {
        description: 'destruct with whitespace before <',
        code: 'destruct <a, b>  # Error: use destruct<a, b>',
      },
      {
        description: 'slice with whitespace before <',
        code: 'slice <0:2>  # Error: use slice<0:2>',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_P008,
    category: 'parse',
    description: 'Retired: bare bracket at expression start',
    messageTemplate:
      'Bare [ at expression start is not valid; use list[...] or dict[...]',
    cause:
      'This error was raised when a bare [ token appeared at expression start, because the parser could not tell a list literal from a dict literal.',
    resolution:
      'This error code is no longer thrown. A bare bracket literal is now equivalent to list[...] or dict[key: val, ...].',
    examples: [
      {
        description: 'Bare list literal (no longer thrown; same as list[...])',
        code: '[1, 2, 3]  # now equivalent to list[1, 2, 3]',
      },
      {
        description: 'Bare dict literal (no longer thrown; same as dict[...])',
        code: '[a: 1, b: 2]  # now equivalent to dict[a: 1, b: 2]',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_P009,
    category: 'parse',
    description: 'Removed sigil syntax',
    messageTemplate: 'Sigil syntax {sigil} was removed; {resolution}',
    cause:
      'Code uses a removed sigil-prefixed collection or extraction form that was replaced by keyword-prefixed syntax.',
    resolution:
      'Replace the sigil form with the keyword-prefixed equivalent. See examples for specific replacements.',
    examples: [
      {
        description: 'Removed tuple sigil',
        code: '*[1, 2]  # Error: use tuple[1, 2]',
      },
      {
        description: 'Removed destructure sigil',
        code: '*<$a, $b>  # Error: use destruct<$a, $b>',
      },
      {
        description: 'Removed slice sigil',
        code: '/<1:3>  # Error: use slice<1:3>',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_P010,
    category: 'parse',
    description: 'Invalid AT expression syntax',
    messageTemplate:
      "'@[' and '@$fn' are not valid expressions; use chain(...) to chain collections",
    cause:
      "The '@' token at expression start is only valid as a do-while loop terminator inside a loop body. '@[...]' and '@$fn' are not supported expression forms.",
    resolution:
      'Use chain(...) to chain collection operations, or restructure the expression to use a valid operator.',
    examples: [
      {
        description: 'Invalid @[ at expression start',
        code: '@[1, 2, 3]  # Error: use chain(...) instead',
      },
      {
        description: 'Invalid @$fn at expression start',
        code: '@$transform  # Error: use chain(...) instead',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_P011,
    category: 'parse',
    description: 'Removed union separator',
    messageTemplate: "The '|' type separator was removed; write {replacement}",
    cause:
      "A '|' followed a type in a type position. Unions are written with the union(...) constructor.",
    resolution:
      "Replace 'A|B' with 'union(A, B)'. Members are types or string, number, bool, or atom literals.",
    examples: [
      {
        description: 'Pipe-separated union',
        code: '1 -> :string|number  # Error: write union(string, number)',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_P012,
    category: 'parse',
    description: 'Removed syntax used',
    messageTemplate: 'Syntax removed: {details}',
    cause:
      'Code uses a syntax form that was removed in a previous version, such as a closure literal, a namespaced host call, or the uniform dict(V) and ordered(V) types.',
    resolution: 'Migrate to the replacement syntax shown in the error message.',
    examples: [
      {
        description: 'Namespaced host-call syntax removed',
        code: 'math::add(1, 2)  # Error: use use<ext:math> => $math, then $math.add(1, 2)',
      },
      {
        description: '-> export pipe syntax removed',
        code: '"value" -> export  # Error: use last-expression result instead',
      },
      {
        description: 'Computed-selector dot forms removed',
        code: 'dict[a: 1] => $d\n$d.("a")  # Error: use $d["a"], or $d.?["a"] to probe',
      },
      {
        description: '|params| closure literal removed',
        code: '|x| ($x * 2)  # Error: use fn(x) { $x * 2 }',
      },
      {
        description: '|x: T|:R closure type literal removed',
        code: '$f -> :|x: number|:string  # Error: use :fn(x: number):string',
      },
      {
        description: 'dict(V) uniform value type removed',
        code: 'dict(number)  # Error: use map(string, number), or name the fields as in dict(a: number)',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_P014,
    category: 'parse',
    description: 'Malformed type argument list',
    messageTemplate: '{details}',
    cause:
      'A type argument list has a syntax error: missing comma, closing paren, or invalid argument.',
    resolution:
      'Check the type argument list for missing commas or closing parentheses.',
    examples: [
      {
        description: 'Missing comma between type arguments',
        code: 'list(string number)  # Error: expected , or )',
      },
      {
        description: 'Missing closing paren',
        code: 'dict(key: string  # Error: expected )',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_P015,
    category: 'parse',
    description: 'Maximum nesting depth exceeded',
    messageTemplate: 'Maximum expression nesting depth exceeded',
    cause:
      'An expression nests primary expressions (e.g. parentheses) deeper than the parser supports.',
    resolution:
      'Reduce the nesting depth of the expression, e.g. by extracting sub-expressions into variables.',
    examples: [
      {
        description: 'Parentheses nested beyond the depth limit',
        code: '('.repeat(151) + '1' + ')'.repeat(151),
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_P020,
    category: 'parse',
    description: "Missing ':' in use<> static form",
    messageTemplate: "Expected ':' after scheme in use<>",
    cause:
      "The static form of use<> requires a ':' separating the scheme from the resource path (e.g., use<scheme:path>).",
    resolution:
      "Add ':' after the scheme identifier. Example: use<module:path.to.resource>",
    examples: [
      {
        description: 'Missing colon in use<>',
        code: 'use<module>  # Error: expected scheme:resource',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_P021,
    category: 'parse',
    description: 'Empty resource after colon in use<>',
    messageTemplate: "Expected resource identifier after ':' in use<>",
    cause:
      "The static form of use<> requires at least one resource segment after ':'.",
    resolution:
      "Provide a resource path after ':'. Example: use<module:resource>",
    examples: [
      {
        description: 'Empty resource in use<>',
        code: 'use<module:>  # Error: missing resource after colon',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_P022,
    category: 'parse',
    description: "Missing '>' to close use<>",
    messageTemplate: "Expected '>' to close use<>",
    cause: "The use<> expression was not closed with a matching '>'.",
    resolution: "Add '>' to close the use<> expression.",
    examples: [
      {
        description: 'Unclosed use<>',
        code: 'use<module:resource  # Error: missing >',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_P023,
    category: 'parse',
    description: 'Malformed frontmatter closing delimiter',
    messageTemplate:
      "Malformed frontmatter closing delimiter: expected exactly '---', found extra '-'",
    cause:
      "The frontmatter block's closing delimiter has more than three dashes.",
    resolution: "Write the closing delimiter as exactly three dashes: '---'.",
    examples: [
      {
        description: 'Closing delimiter with an extra dash',
        code: '---\nmodel: opus\n----\nlog(1)',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_P024,
    category: 'parse',
    description: "Comment needs a space after '#'",
    messageTemplate:
      "Atom #NAME directly follows an expression on the same line; a comment needs a space after '#'",
    cause:
      "A '#' followed directly by a letter or underscore starts an atom literal, not a comment. Text such as '#note' after an expression reads as an atom where a comment was meant.",
    resolution:
      "Put a space after '#' to write a comment, as in '# note'. Use an atom only where a value is expected.",
    examples: [
      {
        description: "Comment missing the space after '#'",
        code: '1 #note',
      },
      {
        description: 'Comment text read as an atom followed by a word',
        code: '#TODO fix this later',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_P025,
    category: 'parse',
    description: 'Control statement options in angle brackets',
    messageTemplate:
      "Options of '{keyword}' go in parentheses: write '{keyword}(...)', not '{keyword}<...>'",
    cause:
      "A control statement (guard, retry, timeout, pass, or the loop 'do') has its options written between '<' and '>'. These keywords take their options as a dict in parentheses after the keyword. Angle brackets are reserved for 'slice<...>', 'destruct<...>', and 'use<...>'.",
    resolution:
      "Write the options in parentheses: 'retry(attempts: 3)', 'guard(on: #TIMEOUT)', 'timeout(total: $d)', 'pass(async: true)', 'do(limit: 100)'. The retry bound 'limit' is now 'attempts'. The pass option that took #IGNORE is now 'ignore_halts: true'.",
    examples: [
      {
        description: 'Retry options in angle brackets',
        code: 'retry<limit: 3> { 1 }',
      },
      {
        description: 'Pass option in angle brackets',
        code: 'pass<async: true> { 1 }',
      },
      {
        description: 'Loop options in angle brackets',
        code: 'do<limit: 10> { $ + 1 } while ($ < 3)',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_P026,
    category: 'parse',
    description: 'Destructure mixes positional and keyed elements',
    messageTemplate:
      'Destructure pattern cannot mix positional and keyed elements',
    cause:
      "A destructure pattern lists both positional elements ('$a', '_', or a nested destruct) and keyed elements ('key: $b'). A pattern matches either a list or tuple by position, or a dict or ordered by key, not both.",
    resolution:
      'Use only positional elements to destructure a list or tuple, or only keyed elements to destructure a dict or ordered.',
    examples: [
      {
        description: 'Positional and keyed elements in one pattern',
        code: 'list[1, 2] -> destruct<$a, b: $c>',
      },
      {
        description: 'Keyed element followed by a skip',
        code: 'dict[a: 1] -> destruct<a: $x, _>',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_P027,
    category: 'parse',
    description: 'Duplicate key in a dict, ordered, or map',
    messageTemplate: "Duplicate key '{key}' in {collection}",
    cause:
      'A dict, ordered, or map literal, or a dict or ordered type, spells the same key twice. Dict and ordered keys are compared as strings, so 1 and "1" are the same key. A map key is a value, so two literal map keys collide only when equal by value: 1 and 1.0 collide, 1 and "1" do not.',
    resolution: 'Remove the repeated key, or give each entry a distinct key.',
    examples: [
      {
        description: 'Identifier key repeated',
        code: 'dict[a: 1, a: 2]',
      },
      {
        description: 'Number key and string key spell the same key',
        code: 'dict[1: "x", "1": "y"]',
      },
      {
        description: 'Type fields spell the same key twice',
        code: 'dict(a: number, "a": string)',
      },
      {
        description: 'Map literal repeats a key',
        code: 'map[#a: 1, #a: 2]',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_P028,
    category: 'parse',
    description: 'Invalid unnamed fn parameters',
    messageTemplate: '{details}',
    cause:
      "An fn parameter list declares a third unnamed param, mixes named and unnamed params, or gives an unnamed param a default. Unnamed params bind '$' and '$@', so at most two are allowed, and they take no name or default.",
    resolution:
      'Declare at most two unnamed params, keep a parameter list all named or all unnamed, and move any default onto a named param.',
    examples: [
      {
        description: 'Three unnamed params',
        code: 'fn(number, number, number) { $ }',
      },
      {
        description: 'Named and unnamed params mixed',
        code: 'fn(x: number, string) { $x }',
      },
      {
        description: 'Default on an unnamed param',
        code: 'fn(number = 1) { $ }',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_P029,
    category: 'parse',
    description: "fn() or named-param fn body reads '$' or '$@'",
    messageTemplate:
      "fn() declares no params, so its body cannot read '$' or '$@'",
    cause:
      "A function written fn() or fn(x) declares a parameter list, so nothing binds '$' or '$@' in its body; a named param is read as '$x'.",
    resolution:
      "Declare the params the body reads, as in 'fn(number) { $ }', or drop the read.",
    examples: [
      {
        description: "Empty fn() reading '$'",
        code: 'fn() { $ + 1 }',
      },
      {
        description: "Empty fn() reading '$@'",
        code: 'fn() { $@ }',
      },
      {
        description: "Named param fn reading '$'",
        code: 'fn(x) { $ }',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_P030,
    category: 'parse',
    description: "List or dict literal pipe target reads '$'",
    messageTemplate:
      "Literal pipe target cannot read '$' at its top level; wrap the literal in a block, as in '3 -> { list[$, $] }'",
    cause:
      "A list or dict literal used as a pipe target builds a new value and is not handed the piped value, so a '$' at its top level has nothing to read.",
    resolution:
      "Wrap the literal in a block so '$' reads the piped value, as in '3 -> { list[$, $] }'.",
    examples: [
      {
        description: "List literal target reading '$'",
        code: '3 -> list[$, $]',
      },
      {
        description: "Dict literal target reading '$'",
        code: '"a" -> dict[a: $]',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_P031,
    category: 'parse',
    description: 'Block or string target ignores the piped value',
    messageTemplate:
      "Block pipe target does not read the piped value; reference '$' in it",
    cause:
      "A block or string used as a pipe target discards the piped value when its body never reads '$', so the pipe has no effect on the result.",
    resolution:
      "Reference '$' in the block or string, as in '5 -> \"x{$}\"', or drop the pipe and write the value directly.",
    examples: [
      {
        description: 'String target that ignores the piped value',
        code: '5 -> "x"',
      },
      {
        description: 'Block target that ignores the piped value',
        code: '3 -> { 5 }',
      },
    ],
  },

  // Runtime Errors (RILL-R0xx)
  {
    errorId: ERROR_IDS.RILL_R001,
    category: 'runtime',
    description: 'Argument or binding mismatch',
    messageTemplate:
      'Function {function} expects parameter {param} (position {position}) to be {expected}, got {actual}',
    cause:
      'An argument does not match the declared parameter type, the call has the wrong arity or a spread binding error, a type-locked variable or a typed destructure element receives a value of another type, a script reassigns an outer variable, or the call target is not callable.',
    resolution:
      'Pass a value of the correct type, or convert it before passing. Check the function signature for expected types and arity, keep variable types stable after first assignment, capture to a new name instead of reassigning an outer variable, and call only callable values.',
    examples: [
      {
        description: 'String passed to number parameter',
        code: 'fn(x: number) { $x * 2 } => $double\n"5" -> $double()',
      },
      {
        description: 'Number assigned to string-locked variable',
        code: '"a" => $x\n5 => $x  # Error: $x is locked to string',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R002,
    category: 'runtime',
    description: 'Operation not valid for its operands or context',
    messageTemplate:
      'Operator {operator} cannot be applied to {leftType} and {rightType}',
    cause:
      'An operation received an operand, key, or receiver of the wrong type or shape. Rill does not perform implicit type coercion. Families: an operator applied to incompatible operand types, including division or modulo by zero and logical or negation operators on non-bool values; ordering two durations whose calendar and clock components disagree; a list[...] dispatch with a non-number index, a missing index, or a spread that is not a list or tuple; a non-bool condition in a conditional, while, do-while, or assert; a non-string message in an `error` statement; an index or key of the wrong type, or a receiver that cannot be indexed (for example "Cannot index string" or "Cannot index iterator"); a destructure pattern that does not match the shape of the value; a call or dispatch on a non-callable target, or property access on a non-dict value; a spread of the wrong type in a list, dict, or annotation literal; a collection operator applied to a source that is not a list, tuple, string, dict, ordered, map, iterator, or stream; and an iterator or stream protocol violation, such as a `.next` that is not a function or does not return the expected step. The same code is raised when a script uses a reserved brand key (such as `__type` or `__rill_atom`) as a dict or ordered field name or as an annotation key, because such a key would let user data masquerade as a branded runtime value.',
    resolution:
      'Ensure both operands are compatible types. Convert values explicitly if needed using type-specific methods. Rename any field or annotation key that collides with a reserved brand key.',
    examples: [
      {
        description: 'Adding string and number',
        code: '"5" + 1  # Error: no implicit coercion',
      },
      {
        description: 'Indexing a string',
        code: '"abc" => $s\n$s[0]  # Error: Cannot index string',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R003,
    category: 'runtime',
    description: 'Method receiver type mismatch',
    messageTemplate: 'Method {method} cannot be called on {type}',
    cause:
      'Method called on value of wrong type. String methods require strings, list methods require lists, etc. Also raised when a type value is asked for a property its kind does not define, such as `inner` on a leaf type.',
    resolution:
      'Call method on correct type, or convert value before calling. Check method documentation for receiver type. For a type value, probe with `.?inner` or recover with `??`.',
    examples: [
      {
        description: 'String method on number',
        code: '123 -> .upper()  # upper() is a string method',
      },
      {
        description: 'String method on list',
        code: 'list[1, 2] -> .trim()  # trim() is a string method',
      },
      {
        description: 'Property a type value does not define',
        code: 'string => $t\n$t.inner  # Error: a leaf type has no inner',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R005,
    category: 'runtime',
    description: 'Undefined variable',
    messageTemplate: 'Variable {name} is not defined',
    cause:
      'Variable referenced before assignment, or variable name misspelled.',
    resolution:
      'Assign value to variable before use (value => $var), or check spelling. Variables must be captured before reference.',
    examples: [
      {
        description: 'Variable used before assignment',
        code: '$count + 1  # $count never assigned',
      },
      {
        description: 'Typo in variable name',
        code: '"hi" => $mesage\n$message  # Typo: mesage vs message',
      },
      {
        description: 'Variable out of scope',
        code: '{ "local" => $x }\n$x  # $x only exists inside block',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R006,
    category: 'runtime',
    description: 'Undefined function',
    messageTemplate: 'Function {name} is not defined',
    cause:
      'Function name not found in runtime context (not a built-in or host-provided function).',
    resolution:
      'Check function name spelling, ensure function is provided by host application, or verify module imports.',
    examples: [
      {
        description: 'Misspelled function name',
        code: 'leng("hello")  # Should be length()',
      },
      {
        description: 'Missing host function',
        code: 'fetch($url)  # Host must register fetch',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R007,
    category: 'runtime',
    description: 'Undefined method',
    messageTemplate: 'Method {method} is not defined on {type}',
    cause:
      'Method name not supported for the given type, or method name misspelled.',
    resolution:
      'Check method documentation for the type. Verify method name spelling and that it exists for this type.',
    examples: [
      {
        description: 'Method not defined for the type',
        code: 'list[1, 2] -> .push(3)  # lists have no push method',
      },
      {
        description: 'Misspelled method name',
        code: '"hello" -> .upcase()  # Should be .upper()',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R008,
    category: 'runtime',
    description: 'Undefined annotation',
    messageTemplate: 'Annotation {key} is not defined',
    cause: 'Annotation key accessed but not set on statement or parameter.',
    resolution:
      'Set annotation before accessing (^(key: value)), or check annotation key spelling.',
    examples: [
      {
        description: 'Accessing undefined annotation',
        code: 'fn(x: number) { $x } => $f\n$f.^timeout  # No ^(timeout: ...) set',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R009,
    category: 'runtime',
    description: 'Key or index not found',
    messageTemplate: 'Property {property} not found on {type}',
    cause:
      'A dict, ordered, or map key, or a list, tuple or ordered index, does not exist in the value. Index access through [], .at, or list[...] dispatch raises it when the index is outside the valid range.',
    resolution:
      'Check property name spelling, verify the property exists, or use null-coalescing (??) to provide default. For safe access, test with an existence check such as .?field.',
    examples: [
      {
        description: 'Missing dict key',
        code: 'dict[name: "x"] -> .age  # age key not in dict',
      },
      {
        description: 'Index out of bounds (also .at, list dispatch)',
        code: 'list[1, 2, 3] => $items\n$items[5]  # Only 3 elements (0-2)',
      },
      {
        description: 'Out-of-range index through .at',
        code: 'list[1, 2] -> .at(9)  # Only 2 elements (0-1)',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R010,
    category: 'runtime',
    description: 'Iteration limit exceeded',
    messageTemplate: 'Iteration limit of {limit} exceeded',
    cause:
      'Loop or collection operation exceeded configured iteration limit (prevents infinite loops). The output caps of take, batch, window, start_when and stop_when raise the same code.',
    resolution:
      'Reduce data size, adjust iteration limit via RuntimeOptions, or check for infinite loop conditions. Every operator, function and construct that raises this code halts fatally, including the bounded slicing operators (take, batch, window, start_when, stop_when). guard and retry cannot recover it.',
    examples: [
      {
        description: 'Infinite loop without termination',
        code: 'while (true) do { "looping" }  # Never terminates',
      },
      {
        description: 'Large collection with default limit',
        code: 'range(0, 20000) -> seq({ $ })  # May exceed default limit',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R011,
    category: 'runtime',
    description: 'Invalid regex pattern',
    messageTemplate: 'Invalid regex pattern: {pattern}',
    cause:
      'Regular expression pattern has invalid syntax or unsupported features.',
    resolution:
      'Fix regex syntax errors. Check for unescaped special characters, unclosed groups, or invalid quantifiers.',
    examples: [
      {
        description: 'Unclosed group in an autoExceptions pattern',
        code: '# createRuntimeContext({ autoExceptions: ["(abc"] })  # Missing closing )',
      },
      {
        description: 'Unclosed character class in an autoExceptions pattern',
        code: '# createRuntimeContext({ autoExceptions: ["[a"] })  # Missing closing ]',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R012,
    category: 'runtime',
    description: 'Operation timeout',
    messageTemplate: 'Operation timed out after {timeout}ms',
    cause: 'Function execution exceeded configured timeout duration.',
    resolution:
      'Increase timeout via RuntimeOptions, optimize slow operations, or add ^(timeout: ms) annotation to specific calls.',
    examples: [
      {
        description: 'Slow host function exceeds the host timeout',
        code: 'slow_api()  # Times out if the host timeout elapses first',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R013,
    category: 'runtime',
    description: 'Retired: execution aborted',
    messageTemplate: 'Execution aborted by signal',
    cause:
      'This error was raised when the host application cancelled execution via AbortSignal.',
    resolution:
      'This error code is no longer thrown. Cancellation now raises the uncatchable #DISPOSED halt.',
    examples: [
      {
        description: 'User cancellation in UI (now halts with #DISPOSED)',
        code: '# Long-running script cancelled by user',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R014,
    category: 'runtime',
    description: 'Retired: auto-exception triggered',
    messageTemplate: 'Auto-exception triggered: pattern {pattern} matched',
    cause:
      'This error was raised when a value matched an auto-exception pattern configured by the host.',
    resolution:
      'This error code is no longer thrown. A string pipe value that matches an autoExceptions pattern now halts with the non-catchable #R999 atom. Handle the condition that produced the matched pattern, or adjust the autoExceptions configuration.',
    examples: [
      {
        description:
          'Output matching an autoExceptions pattern (no longer raised; now a #R999 halt)',
        code: '"ERROR: upstream failed"  # Host configured autoExceptions: ["^ERROR:"]',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R015,
    category: 'runtime',
    description: 'Assertion failed',
    messageTemplate: 'Assertion failed: {condition}',
    cause: 'Assertion statement evaluated to false.',
    resolution:
      'Fix the condition causing assertion failure, or remove/adjust assertion if condition is incorrect.',
    examples: [
      {
        description: 'Basic assertion',
        code: '0 => $count\nassert $count > 0  # Fails because $count is 0',
      },
      {
        description: 'Assertion with message',
        code: '17 => $age\nassert $age >= 18 "Must be adult"',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R016,
    category: 'runtime',
    description: 'Error statement executed',
    messageTemplate: 'Error raised: {message}',
    cause: 'Error statement executed explicitly in code.',
    resolution:
      'This is intentional error raising. Fix the condition that triggers the error statement, or handle the error case differently.',
    examples: [
      {
        description: 'Explicit error',
        code: 'error "Invalid configuration"',
      },
      {
        description: 'Conditional error',
        code: '"failed" => $status\n($status == "failed") ? { error "Process failed" } ! "ok"',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R017,
    category: 'runtime',
    description: 'fs extension: unknown mount',
    messageTemplate: 'mount "{mountName}" not configured',
    cause:
      'Script references mount name that does not exist in fs extension configuration, or mount path is invalid.',
    resolution:
      'Verify mount name is correct, ensure mount is configured in createFsExtension() call, and check mount path exists.',
    examples: [
      {
        description: 'Unknown mount',
        code: 'use<ext:fs> => $fs\n$fs.read("unknown", "file.txt")  # Mount "unknown" not in config',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R018,
    category: 'runtime',
    description: 'fs extension: path escapes mount boundary',
    messageTemplate: 'path escapes mount boundary',
    cause:
      'Path traversal attempt (using .. or symlinks) escapes configured mount boundary.',
    resolution:
      'Remove path traversal attempts, use paths relative to mount root, or reconfigure mount boundaries.',
    examples: [
      {
        description: 'Path traversal with ..',
        code: 'use<ext:fs> => $fs\n$fs.read("data", "../../etc/passwd")  # Attempts escape',
      },
      {
        description: 'Symlink escape',
        code: 'use<ext:fs> => $fs\n$fs.read("data", "symlink_to_root")  # Symlink points outside mount',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R019,
    category: 'runtime',
    description: 'fs extension: file type not permitted in mount',
    messageTemplate: 'file type not permitted in mount "{mountName}"',
    cause:
      'Filename does not match mount glob pattern (e.g., trying to read .exe when only *.csv allowed).',
    resolution:
      'Use file with allowed extension, or reconfigure mount glob pattern to permit file type.',
    examples: [
      {
        description: 'Glob mismatch',
        code: 'use<ext:fs> => $fs\n$fs.read("csv_only", "data.json")  # Mount configured with glob: "*.csv"',
      },
      {
        description: 'Multiple extensions',
        code: 'use<ext:fs> => $fs\n$fs.read("configs", "app.ini")  # Mount glob: "*.{json,yaml}"',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R020,
    category: 'runtime',
    description: 'fs extension: mount does not permit operation',
    messageTemplate: 'mount "{mountName}" does not permit {operation}',
    cause:
      'Operation (read or write) not permitted by mount mode (e.g., write to read-only mount).',
    resolution:
      'Use mount with appropriate mode, or reconfigure mount to allow operation.',
    examples: [
      {
        description: 'Write to read-only mount',
        code: 'use<ext:fs> => $fs\n$fs.write("readonly", "file.txt", "data")  # Mount mode: "read"',
      },
      {
        description: 'Read from write-only mount',
        code: 'use<ext:fs> => $fs\n$fs.read("writeonly", "file.txt")  # Mount mode: "write"',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R021,
    category: 'runtime',
    description: 'fs extension: permission denied or file not found',
    messageTemplate: 'permission denied: {path}',
    cause:
      'Operating system denied access to file (EACCES/EPERM), or file does not exist (ENOENT).',
    resolution:
      'Check file permissions, verify file exists, ensure user has appropriate access rights.',
    examples: [
      {
        description: 'Permission denied',
        code: 'use<ext:fs> => $fs\n$fs.read("data", "protected.txt")  # File exists but no read permission',
      },
      {
        description: 'File not found',
        code: 'use<ext:fs> => $fs\n$fs.read("data", "missing.txt")  # File does not exist',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R022,
    category: 'runtime',
    description: 'fetch extension: HTTP 4xx client error',
    messageTemplate: '{namespace}: HTTP {status} — {body}',
    cause: 'HTTP request returned a 4xx client error status code.',
    resolution:
      'Check request parameters, verify authentication, or adjust request payload.',
    examples: [
      {
        description: 'HTTP 404 Not Found',
        code: 'use<ext:fetch> => $fetch\n$fetch.get("api", "/nonexistent")  # Returns 404',
      },
      {
        description: 'HTTP 400 Bad Request',
        code: 'use<ext:fetch> => $fetch\n$fetch.post("api", "/users", dict[invalid: "data"])  # Returns 400',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R023,
    category: 'runtime',
    description: 'fetch extension: HTTP 5xx after retries',
    messageTemplate: '{namespace}: HTTP {status} after {retries} retries',
    cause: 'HTTP request returned a 5xx server error after all retry attempts.',
    resolution:
      'Check server status, reduce request frequency, or increase retry limit.',
    examples: [
      {
        description: 'HTTP 503 Service Unavailable',
        code: 'use<ext:fetch> => $fetch\n$fetch.get("api", "/resource")  # Server returns 503',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R024,
    category: 'runtime',
    description: 'fetch extension: request timeout',
    messageTemplate: '{namespace}: request timeout ({timeoutMs}ms)',
    cause: 'HTTP request exceeded configured timeout duration.',
    resolution:
      'Increase timeout via extension configuration, or optimize server response time.',
    examples: [
      {
        description: 'Slow API endpoint',
        code: 'use<ext:fetch> => $fetch\n$fetch.get("api", "/slow")  # Times out if exceeds limit',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R025,
    category: 'runtime',
    description: 'fetch extension: network error',
    messageTemplate: '{namespace}: network error — {message}',
    cause:
      'Network request failed (DNS resolution, connection refused, or other network issue).',
    resolution:
      'Check network connectivity, verify server is reachable, or check firewall settings.',
    examples: [
      {
        description: 'Connection refused',
        code: 'use<ext:fetch> => $fetch\n$fetch.get("api", "/down")  # Server not running',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R026,
    category: 'runtime',
    description: 'fetch extension: invalid JSON response',
    messageTemplate: '{namespace}: invalid JSON response',
    cause: 'Response body could not be parsed as JSON.',
    resolution:
      'Check response Content-Type header, verify server returns valid JSON, or use raw response parsing.',
    examples: [
      {
        description: 'HTML error page returned as JSON',
        code: 'use<ext:fetch> => $fetch\n$fetch.get("api", "/html")  # Server returns HTML instead of JSON',
      },
    ],
  },

  // AHI Extension Errors (RILL-R027–RILL-R034)
  {
    errorId: ERROR_IDS.RILL_R027,
    category: 'runtime',
    description: 'ahi extension: validation failed (HTTP 400)',
    messageTemplate: '{message}',
    cause: 'Downstream agent rejected the request with HTTP 400.',
    resolution: 'Check request parameters match the downstream agent schema.',
    examples: [
      {
        description: 'Missing required parameter',
        code: 'use<ext:ahi> => $ahi\n$ahi.parser(dict[])  # Agent expects a non-empty params dict',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R028,
    category: 'runtime',
    description: 'ahi extension: agent unreachable (HTTP 404)',
    messageTemplate: '{message}',
    cause: 'Downstream agent endpoint returned HTTP 404.',
    resolution: 'Verify the agent URL is correct and the agent is deployed.',
    examples: [
      {
        description: 'Wrong agent path',
        code: 'use<ext:ahi> => $ahi\n$ahi.removed(dict[input: "x"])  # Agent URL points at a removed route',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R029,
    category: 'runtime',
    description: 'ahi extension: downstream exec failed',
    messageTemplate: '{message}',
    cause: 'Downstream agent returned HTTP 500.',
    resolution: 'Check downstream agent logs for the root cause.',
    examples: [
      {
        description: 'Unhandled error in downstream agent',
        code: 'use<ext:ahi> => $ahi\n$ahi.crashing(dict[input: "x"])  # Downstream agent crashes',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R030,
    category: 'runtime',
    description: 'ahi extension: timeout exceeded',
    messageTemplate: '{message}',
    cause: 'HTTP request to downstream agent exceeded configured timeout.',
    resolution:
      'Increase the AHI extension timeout or reduce downstream latency.',
    examples: [
      {
        description: 'Slow downstream agent',
        code: 'use<ext:ahi> => $ahi\n$ahi.slow(dict[input: "x"])  # Agent exceeds the configured timeout',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R031,
    category: 'runtime',
    description: 'ahi extension: connection refused',
    messageTemplate: '{message}',
    cause:
      'Network error contacting downstream agent (DNS failure, connection refused).',
    resolution:
      'Verify the agent URL, ensure the agent is running, and check network access.',
    examples: [
      {
        description: 'Agent not running',
        code: 'use<ext:ahi> => $ahi\n$ahi.offline(dict[input: "x"])  # Agent service is down',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R032,
    category: 'runtime',
    description: 'ahi extension: rate limited (HTTP 429)',
    messageTemplate: '{message}',
    cause: 'Downstream agent returned HTTP 429 (rate limited).',
    resolution:
      'Reduce request frequency or increase rate limits on the downstream agent.',
    examples: [
      {
        description: 'Too many concurrent requests',
        code: 'use<ext:ahi> => $ahi\n$ahi.busy(dict[input: "x"])  # Agent enforces per-second request quota',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R033,
    category: 'runtime',
    description: 'ahi extension: extension disposed',
    messageTemplate: '{message}',
    cause: 'AHI extension has been disposed; no further calls are permitted.',
    resolution:
      'Do not call AHI functions after the extension has been disposed.',
    examples: [
      {
        description: 'Call after dispose',
        code: 'use<ext:ahi> => $ahi\n$ahi.disposed(dict[input: "x"])  # Host disposed the extension before this call',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R034,
    category: 'runtime',
    description: 'ahi extension: downstream HTTP error',
    messageTemplate: '{message}',
    cause: 'Downstream agent returned an unexpected HTTP error status code.',
    resolution:
      'Check the downstream agent for details about the error status.',
    examples: [
      {
        description: 'HTTP 503 Service Unavailable',
        code: 'use<ext:ahi> => $ahi\n$ahi.flaky(dict[input: "x"])  # Downstream returns 503',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R035,
    category: 'runtime',
    description: 'ahi extension: agent unresolvable',
    messageTemplate: '{message}',
    cause:
      'Registry could not resolve the symbolic agent name at boot or on first call.',
    resolution:
      'Verify the agent is registered in the registry and the registry URL is correct.',
    examples: [
      {
        description: 'Agent not registered',
        code: 'use<ext:ahi> => $ahi\n$ahi.unregistered(dict[input: "x"])  # Registry has no entry for the agent',
      },
    ],
  },

  // Collection literal, conversion, chain, and list dispatch errors (RILL-R036–RILL-R042)
  {
    errorId: ERROR_IDS.RILL_R036,
    category: 'runtime',
    description: 'Incompatible convert source/target',
    messageTemplate: 'cannot convert {source} to {target}',
    cause:
      'The `-> type` form does not support conversion between the given source and target types. -> string has no route from a function, an iterator, or a vector, or from a list, dict, tuple, ordered, or map that holds one at any depth, and interpolating or joining one halts the same way. -> string has no route from a datetime, or from a collection that holds a datetime or a duration, though interpolation prints them; a duration alone converts to its printed form. -> number accepts only string (must be numeric) and bool (produces 0 or 1). Other targets (-> bool, -> list, -> dict, -> tuple, -> ordered, -> map) have their own accepted sources. A map converts to a dict only when every key is a string, so a map keyed by atoms or numbers halts; a list has no route to a map, so `list -> map` halts.',
    resolution:
      'Check the target type. A function, an iterator, or a vector, or a collection that holds one, has no string form; read its type with .^type instead. Interpolate a datetime or duration instead of converting it. For -> number, only string and bool sources are accepted. Verify the source type matches the accepted sources for the target type.',
    examples: [
      {
        description: 'String to list conversion',
        code: '"hello" -> list  # Not allowed',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R037,
    category: 'runtime',
    description: 'dict -> ordered without structural signature',
    messageTemplate:
      'dict to ordered conversion requires structural type signature',
    cause:
      'Converting a dict to ordered with -> ordered requires an explicit ordered(field: type, ...) type signature to determine field order.',
    resolution:
      'Provide a structural type signature: $dict -> ordered(name: string, age: number)',
    examples: [
      {
        description: 'Missing structural signature',
        code: 'dict[a: 1] -> ordered  # Ambiguous field order',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R038,
    category: 'runtime',
    description: 'Non-parseable string to number',
    messageTemplate: 'cannot convert string "{value}" to number',
    cause: 'The string does not represent a valid number.',
    resolution:
      'Ensure the string contains a valid numeric format before converting with -> number.',
    examples: [
      {
        description: 'Non-numeric string',
        code: '"hello" -> number  # Not a number',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R039,
    category: 'runtime',
    description: 'Retired: type-value variable dispatch (`:>` form)',
    messageTemplate: 'expected type value, got {actual}',
    cause:
      'This error was raised by the legacy `:>$var` conversion form when the variable did not hold a type value. The `:>` operator has been removed; variable dispatch now falls through to RILL-R002 when the target variable does not hold a dispatchable value.',
    resolution:
      'This error code is no longer thrown. If a variable pipe target produces an unexpected dispatch error, see RILL-R002.',
    examples: [
      {
        description:
          'Legacy: `:>$var` where $var held a string (no longer thrown; produces RILL-R002)',
        code: '# "list" => $t\n# "hello" :> $t  # was: expected type value, got string',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R040,
    category: 'runtime',
    description: 'Non-callable chain, start_when, stop_when arg',
    messageTemplate: 'chain() argument must be a function or list of functions',
    cause:
      'The chain() built-in received a value that is neither a function nor a list of functions, or a list element was not a function. The start_when and stop_when built-ins received a predicate that is not callable. The halt is not catchable by guard or retry.',
    resolution:
      'Pass a single function or a list of functions to chain(), and a function predicate to start_when and stop_when.',
    examples: [
      {
        description: 'Passing a number to chain()',
        code: '5 -> chain(42)  # 42 is not a function',
      },
      {
        description: 'Passing a non-function predicate to start_when',
        code: 'list[1, 2, 3] -> start_when(42)  # 42 is not a function',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R041,
    category: 'runtime',
    description: 'Retired: list dispatch non-integer index',
    messageTemplate: 'list index must be an integer',
    cause:
      'This error was raised when the index piped to a list[...] dispatch was not an integer.',
    resolution:
      'This error code is no longer thrown. A non-number index now raises RILL-R002, and a non-integer number halts with #INVALID_INPUT ("<Kind> index must be an integer, got <index>").',
    examples: [
      {
        description:
          'Floating-point index (no longer raised; now #INVALID_INPUT)',
        code: '1.5 -> list["a", "b"]  # Not an integer',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R042,
    category: 'runtime',
    description: 'Retired: list dispatch index out of range',
    messageTemplate: 'list index {n} out of range (length: {m})',
    cause:
      'This error was raised when the index piped to a list[...] dispatch was outside the valid range.',
    resolution:
      'This error code is no longer thrown. An out-of-range index now raises RILL-R009 ("<Kind> index out of bounds: <index>"). Use an index within [0, length-1] or add a fallback with ??.',
    examples: [
      {
        description: 'Index beyond end (no longer raised; now RILL-R009)',
        code: '5 -> list["a", "b"]  # Only 2 elements (indices 0-1)',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R043,
    category: 'runtime',
    description: 'Non-producing function body or script',
    messageTemplate: '{context} produced no value',
    cause:
      'A function body or script contains no statements that produce a value.',
    resolution:
      'Ensure the function body or script ends with an expression that produces a value.',
    examples: [
      {
        description: 'Empty function body',
        code: 'fn(x: number) { } => $f\n$f(1)  # No value produced',
      },
      {
        description: 'Script with only comments',
        code: '# just a comment  # No value produced',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R044,
    category: 'runtime',
    description: 'Missing required member or missing argument',
    messageTemplate:
      "cannot convert {source} to {target}: missing required member '{name}'",
    cause:
      'The `-> type` form requires all fields/elements without defaults to be present in the source value. A call also raises this code with the message "Missing argument for parameter \'<name>\'" when a required parameter receives no argument.',
    resolution:
      'Supply the missing field or element in the source value, or add a default to the type annotation. For a call, pass the missing argument or give the parameter a default.',
    examples: [
      {
        description: 'Dict missing a required field',
        code: '[name: "Alice"] -> dict(name: string, age: number)  # age is missing',
      },
      {
        description: 'Tuple missing a required element',
        code: 'tuple["a"] -> tuple(string, number)  # element at position 1 is missing',
      },
    ],
  },

  {
    errorId: ERROR_IDS.RILL_R045,
    category: 'runtime',
    description: 'Too many arguments passed to callable',
    messageTemplate:
      'Function expects {expectedCount} {expectedNoun}, got {actualCount}',
    cause:
      'The number of arguments passed to a callable exceeds the number of declared parameters.',
    resolution:
      'Remove the excess arguments or add more parameters to the callable definition.',
    examples: [
      {
        description: 'Too many arguments to a two-param function',
        code: 'fn(x: number, y: number) { $x + $y } => $add\n$add(1, 2, 3)  # 3 args, 2 params',
      },
    ],
  },

  // Resolver errors (RILL-R050–RILL-R059)
  {
    errorId: ERROR_IDS.RILL_R050,
    category: 'runtime',
    description: 'Module not found in resolver config',
    messageTemplate: "Module '{resource}' not found in resolver config",
    cause:
      'The module ID is absent from the moduleResolver config map. Under use<...> the failure surfaces wrapped as RILL-R056.',
    resolution:
      'Add an entry for the module ID to the moduleResolver config object.',
    examples: [
      {
        description: 'Module absent from the resolver config',
        code: '# moduleResolver("greetings", {})  # "greetings" is not a key of the config',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R051,
    category: 'runtime',
    description: 'Module file read failure',
    messageTemplate: "Failed to read module '{resource}': {reason}",
    cause:
      'The file path mapped to the module ID could not be read. Under use<...> the failure surfaces wrapped as RILL-R056.',
    resolution:
      'Verify the file path exists and the process has read permission.',
    examples: [
      {
        description: 'Module file does not exist',
        code: '# moduleResolver("greetings", { greetings: "/nonexistent/greetings.rill" })  # Path is missing',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R052,
    category: 'runtime',
    description: 'Extension not found in resolver config',
    messageTemplate: "Extension '{name}' not found in resolver config",
    cause:
      'The extension name is absent from the extResolver config map. Under use<...> the failure surfaces wrapped as RILL-R056.',
    resolution:
      'Add an entry for the extension name to the extResolver config object.',
    examples: [
      {
        description: 'Extension absent from the resolver config',
        code: '# extResolver("missing", {})  # "missing" is not a key of the config',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R053,
    category: 'runtime',
    description: 'Member path not found in extension',
    messageTemplate: "Member '{path}' not found in extension '{name}'",
    cause:
      'The dot-path member does not exist in the extension value, or the path descends into a value that is not a plain dict (a callable, tuple, ordered, vector, or stream), which is never traversed. Under use<...> the failure surfaces wrapped as RILL-R056.',
    resolution:
      'Verify the member path matches the structure of the extension dict, and that every segment before the last names a dict.',
    examples: [
      {
        description: 'Nonexistent member',
        code: '# extResolver("app.missing", { app: { ... } })  # "missing" key not in the app extension',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R054,
    category: 'runtime',
    description: 'No resolver registered for scheme',
    messageTemplate: "No resolver registered for scheme '{scheme}'",
    cause:
      'A use<> expression referenced a scheme with no registered resolver. The halt is catchable by guard and retry.',
    resolution:
      'Register a resolver for the scheme via RuntimeOptions.resolvers. Example: resolvers: { myScheme: myResolver }.',
    examples: [
      {
        description: 'Unregistered scheme',
        code: 'use<db:users>  # no resolver registered for "db"',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R055,
    category: 'runtime',
    description: 'Circular resolution detected',
    messageTemplate:
      'Circular resolution detected: {key} is already being resolved',
    cause:
      'A use<> resolver returned source that re-entered the same scheme:resource key. The halt is not catchable by guard or retry.',
    resolution:
      'Remove the circular dependency from module sources. Ensure module A does not directly or indirectly use<module:A>.',
    examples: [
      {
        description: 'Self-referencing module',
        code: 'use<module:a>  # module:a source contains use<module:a>',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R056,
    category: 'runtime',
    description: 'Resolver threw, or returned a malformed result',
    messageTemplate: "Resolver error for '{scheme}:{resource}': {message}",
    cause:
      'The registered resolver function for the given scheme either threw an exception, or returned a result that is not a valid resolver result (e.g. missing or unrecognized `kind`, a `value`/`text` field that is absent or the wrong type, or a `value` that is a function, symbol, bigint, or contains such a non-rill value nested in a dict or list), or the returned source failed to parse. The halt is catchable by guard and retry.',
    resolution:
      'Inspect the original error message in the RILL-R056 detail and fix the resolver implementation.',
    examples: [
      {
        description: 'Network error in resolver',
        code: 'use<module:remote>  # resolver throws "connection refused"',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R057,
    category: 'runtime',
    description: 'use<> identifier must resolve to string',
    messageTemplate: 'use<> identifier must resolve to string, got {type}',
    cause:
      'Variable or computed form of use<> evaluated to a non-string value. The halt is not catchable by guard or retry.',
    resolution:
      'Ensure the variable or expression inside use<> evaluates to a string of the form "scheme:resource".',
    examples: [
      {
        description: 'Variable holds a number',
        code: '42 => $id\nuse<$id>  # $id must be a string',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R058,
    category: 'runtime',
    description: "use<> identifier must contain ':' scheme separator",
    messageTemplate: "use<> identifier must contain ':' scheme separator",
    cause:
      'The dynamic use<> string did not contain a colon separating scheme from resource. The halt is not catchable by guard or retry.',
    resolution:
      'Ensure the string has the format "scheme:resource". Example: "module:greetings".',
    examples: [
      {
        description: 'Missing colon',
        code: '"nocolon" => $id\nuse<$id>  # missing : separator',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R059,
    category: 'runtime',
    description: 'moduleResolver config is not a plain object',
    messageTemplate: 'moduleResolver config must be a plain object',
    cause:
      'The config passed to moduleResolver is not a plain object. Under use<...> the failure surfaces wrapped as RILL-R056.',
    resolution:
      'Pass a plain object as the moduleResolver config (e.g., { myModule: "/app/mod.rill" }). Paths must be absolute; resolve them before passing in.',
    examples: [
      {
        description: 'Non-object config',
        code: '# moduleResolver("greetings", null)  # Config is null, not a plain object',
      },
    ],
  },

  // Legacy syntax removal errors (RILL-R060)
  {
    errorId: ERROR_IDS.RILL_R060,
    category: 'runtime',
    description: 'Removed frontmatter key used',
    messageTemplate: 'Frontmatter key removed: {details}',
    cause:
      'Script uses a frontmatter key that was removed in a previous version.',
    resolution: 'Migrate to the replacement shown in the error message.',
    examples: [
      {
        description: 'use: frontmatter key removed',
        code: '---\nuse:\n  - myMod: ./mod.rill\n---\n# Error: use use<module:...> expression instead',
      },
      {
        description: 'export: frontmatter key removed',
        code: '---\nexport:\n  - $result\n---\n# Error: use last-expression result instead',
      },
    ],
  },

  // parseSource not configured (RILL-R061)
  {
    errorId: ERROR_IDS.RILL_R061,
    category: 'runtime',
    description: 'parseSource not configured in RuntimeContext',
    messageTemplate:
      "Resolver error for '{scheme}:{resource}': parseSource is not configured on RuntimeContext — provide parseSource in RuntimeOptions to use source resolvers",
    cause:
      'A resolver returned { kind: "source" } but RuntimeOptions.parseSource was not provided.',
    resolution:
      'Pass parseSource in RuntimeOptions when constructing the runtime context. parseSource is required for resolvers that return source text.',
    examples: [
      {
        description: 'Missing parseSource option',
        code: 'use<module:greetings>  # resolver returns { kind: "source", text: "..." } but host did not pass parseSource',
      },
    ],
  },

  // Context key not found (RILL-R062)
  {
    errorId: ERROR_IDS.RILL_R062,
    category: 'runtime',
    description: 'Context key not found',
    messageTemplate: "Context key '{key}' not found",
    cause:
      'The requested dot-path key does not exist in the context config. Under use<...> the failure surfaces wrapped as RILL-R056.',
    resolution:
      'Ensure the key is present in the context configuration passed to contextResolver.',
    examples: [
      {
        description: 'Missing top-level key',
        code: '# contextResolver("timeout", {})  # "timeout" is not in the context config',
      },
    ],
  },

  // Context path segment not a dict (RILL-R063)
  {
    errorId: ERROR_IDS.RILL_R063,
    category: 'runtime',
    description: 'Context path segment is not a dict',
    messageTemplate: "Context path '{path}': '{segment}' is not a dict",
    cause:
      'A dot-path segment resolves to a non-dict value, so traversal cannot continue. Under use<...> the failure surfaces wrapped as RILL-R056.',
    resolution:
      'Ensure each intermediate segment in the dot-path is a nested dict in the context config.',
    examples: [
      {
        description: 'Non-dict intermediate segment',
        code: '# contextResolver("limits.max_tokens", { limits: "text" })  # "limits" is a string, not a dict',
      },
    ],
  },

  // Type conversion: string to number (RILL-R064)
  {
    errorId: ERROR_IDS.RILL_R064,
    category: 'runtime',
    description: 'Retired: cannot convert string to number',
    messageTemplate: 'Cannot convert string "{value}" to number',
    cause:
      'This error was raised when a string that is not a valid number was converted with number.',
    resolution:
      'This error code is no longer thrown. Converting a non-numeric string with number now raises RILL-R038. Ensure the string holds a valid number before converting.',
    examples: [
      {
        description:
          'Non-numeric string conversion (no longer raised; now RILL-R038)',
        code: '"hello" -> number  # Not a valid number',
      },
    ],
  },

  // Type conversion: string to bool (RILL-R065)
  {
    errorId: ERROR_IDS.RILL_R065,
    category: 'runtime',
    description: 'Retired: cannot convert string to bool',
    messageTemplate: 'Cannot convert string "{value}" to bool',
    cause:
      'This error was raised when a string other than "true" or "false" was converted with bool.',
    resolution:
      'This error code is no longer thrown. Converting such a string with bool now raises RILL-R036. Use the exact strings "true" or "false".',
    examples: [
      {
        description: 'Invalid bool string (no longer raised; now RILL-R036)',
        code: '"yes" -> bool  # Only "true"/"false" convert',
      },
    ],
  },

  // Type conversion: number to bool (RILL-R066)
  {
    errorId: ERROR_IDS.RILL_R066,
    category: 'runtime',
    description: 'Retired: cannot convert number to bool',
    messageTemplate: 'Cannot convert number {value} to bool',
    cause:
      'This error was raised when a number other than 0 or 1 was converted with bool.',
    resolution:
      'This error code is no longer thrown. Converting such a number with bool now raises RILL-R036. Use 0 (false) or 1 (true).',
    examples: [
      {
        description:
          'Non-binary number conversion (no longer raised; now RILL-R036)',
        code: '42 -> bool  # Only 0 and 1 convert',
      },
    ],
  },

  // JSON serialization: value not serializable (RILL-R067)
  {
    errorId: ERROR_IDS.RILL_R067,
    category: 'runtime',
    description: 'Value is not JSON-serializable',
    messageTemplate: '{typeName} are not JSON-serializable',
    cause:
      'A value that cannot be represented in JSON, such as a function, was serialized. Host code calling serializeValue gets a thrown RILL-R067. Scripts do not see this code: the json built-in halts with #INVALID_INPUT instead.',
    resolution:
      'Convert the value to a serializable type (string, number, bool, list, or dict) before serializing; extract data from functions or iterators first. Scripts check for #INVALID_INPUT; host code catches RILL-R067 from serializeValue.',
    examples: [
      {
        description:
          'Function passed to json (the script halts with #INVALID_INPUT)',
        code: 'fn(x) { $x + 1 } => $f\n$f -> json  # Functions are not serializable',
      },
    ],
  },

  // Method registration: frozen type registration (RILL-R068)
  {
    errorId: ERROR_IDS.RILL_R068,
    category: 'runtime',
    description: 'Type registration is frozen',
    messageTemplate:
      "Cannot populate methods on type '{typeName}': registration is frozen",
    cause:
      'The type registration object was deep-frozen, preventing method assignment.',
    resolution:
      'Ensure type registrations are not deep-frozen before calling populateBuiltinMethods.',
    examples: [
      {
        description: 'Frozen registration object',
        code: '# Object.freeze(registration) prevents method population',
      },
    ],
  },

  // Context validation: function missing description (RILL-R069)
  {
    errorId: ERROR_IDS.RILL_R069,
    category: 'runtime',
    description: 'Function missing required description',
    messageTemplate:
      "Function '{name}' requires description (requireDescriptions enabled)",
    cause:
      'The requireDescriptions option is enabled but the function has no description.',
    resolution:
      'Add a description field to the function definition, or disable requireDescriptions.',
    examples: [
      {
        description: 'Missing function description',
        code: '# registerFunction("greet", { fn: ... }) with requireDescriptions: true',
      },
    ],
  },

  // Context validation: parameter missing description (RILL-R070)
  {
    errorId: ERROR_IDS.RILL_R070,
    category: 'runtime',
    description: 'Parameter missing required description',
    messageTemplate:
      "Parameter '{paramName}' of function '{functionName}' requires description (requireDescriptions enabled)",
    cause:
      'The requireDescriptions option is enabled but a parameter has no description annotation.',
    resolution:
      'Add a description annotation to each parameter, or disable requireDescriptions.',
    examples: [
      {
        description: 'Missing parameter description',
        code: '# param { name: "x", annotations: {} } with requireDescriptions: true',
      },
    ],
  },

  // Context validation: duplicate type registration (RILL-R071)
  {
    errorId: ERROR_IDS.RILL_R071,
    category: 'runtime',
    description: 'Duplicate type registration',
    messageTemplate: "Duplicate type registration '{typeName}'",
    cause:
      'Two type registrations share the same name. Each type name must be unique.',
    resolution: 'Remove or rename the duplicate type registration.',
    examples: [
      {
        description: 'Duplicate type name',
        code: '# Two registrations both named "string"',
      },
    ],
  },

  // Context validation: missing format protocol (RILL-R072)
  {
    errorId: ERROR_IDS.RILL_R072,
    category: 'runtime',
    description: 'Type missing format protocol',
    messageTemplate: "Type '{typeName}' missing required format protocol",
    cause:
      'Every type registration must include a format function in its protocol.',
    resolution: 'Add a format function to the type registration protocol.',
    examples: [
      {
        description: 'Missing format in protocol',
        code: '# TypeRegistration { name: "custom", protocol: {} } missing format',
      },
    ],
  },

  // Context validation: duplicate method on type (RILL-R073)
  {
    errorId: ERROR_IDS.RILL_R073,
    category: 'runtime',
    description: 'Duplicate method on type',
    messageTemplate: "Duplicate method '{methodName}' on type '{typeName}'",
    cause: 'A method with the same name is registered twice on the same type.',
    resolution:
      'Remove the duplicate method registration or rename one of them.',
    examples: [
      {
        description: 'Method registered twice',
        code: '# Type "string" has two methods both named "split"',
      },
    ],
  },

  // Value validation: empty vector (RILL-R074)
  {
    errorId: ERROR_IDS.RILL_R074,
    category: 'runtime',
    description: 'Vector requires at least one dimension',
    messageTemplate: 'Vector data must have at least one dimension',
    cause:
      'An empty Float32Array was passed to createVector. Vectors must have at least one element.',
    resolution: 'Provide a non-empty Float32Array when creating vectors.',
    examples: [
      {
        description: 'Zero-dimension vector',
        code: '# createVector(new Float32Array([]), "model")  # No dimensions',
      },
    ],
  },

  // Extension validation: missing event field (RILL-R075)
  {
    errorId: ERROR_IDS.RILL_R075,
    category: 'runtime',
    description: 'Event missing event field',
    messageTemplate: 'Event must include non-empty event field',
    cause:
      'The event object passed to emitExtensionEvent has no event field or the field is empty.',
    resolution: 'Include a non-empty string event field in the event object.',
    examples: [
      {
        description: 'Empty event field',
        code: '# emitExtensionEvent(ctx, { event: "" })  # Empty event name',
      },
    ],
  },

  // Module resolution: unknown module (RILL-R076)
  {
    errorId: ERROR_IDS.RILL_R076,
    category: 'runtime',
    description: 'Unknown module resource',
    messageTemplate: "Unknown module '{resource}'",
    cause:
      'The module resolver received a resource identifier it does not recognize. Under use<...> the failure surfaces wrapped as RILL-R056.',
    resolution:
      'Use a valid module resource. The ext module resolver only handles the "ext" resource.',
    examples: [
      {
        description: 'Invalid module resource',
        code: '# The resolver of a createTestContext() context receives "unknown"  # Only "ext" is served',
      },
    ],
  },

  // Callable validation: invalid default value (RILL-R077)
  {
    errorId: ERROR_IDS.RILL_R077,
    category: 'runtime',
    description: 'Invalid parameter default value',
    messageTemplate:
      "Invalid defaultValue for parameter '{paramName}': expected {expectedType}, got {actualType}",
    cause:
      'The default value type does not match the declared parameter type. Explicit host registration checks nested field defaults and return-type defaults too; a nested mismatch reads "Default value for field \'a\' must be X, got Y".',
    resolution:
      'Ensure every defaultValue, including nested field defaults and return-type defaults, matches its declared type in the function definition.',
    examples: [
      {
        description: 'Type mismatch in default',
        code: '# param { name: "x", type: "number", defaultValue: "hello" }  # String default for a number',
      },
    ],
  },

  // Legacy :> conversion syntax (RILL-R078)
  // Registered for documentation; parser emission wired in Phase 3 task 3.1.
  {
    errorId: ERROR_IDS.RILL_R078,
    category: 'runtime',
    description: 'Legacy :> conversion syntax',
    messageTemplate:
      "Legacy ':>' conversion syntax removed; use '-> {target}' instead",
    cause:
      "The parser encountered the legacy ':>type' conversion operator. The '->' pipe operator is now the unified syntax for both function dispatch and type conversion dispatch.",
    resolution:
      "Replace ':>type' with '-> type'. The target type keyword follows the pipe directly: '-> :>string' becomes '-> string', '-> :>ordered(...)' becomes '-> ordered(...)'.",
    examples: [
      {
        description: 'Legacy conversion syntax',
        code: '42 -> :>string\n"3.14" -> :>number\nlist[1, 2] -> :>tuple',
      },
    ],
  },

  // Legacy loop syntax: pre-loop @ (RILL-R079)
  {
    errorId: ERROR_IDS.RILL_R079,
    category: 'runtime',
    description: 'Legacy pre-loop @ syntax',
    messageTemplate: 'Migration error: use `while (cond) do { body }`',
    cause:
      "The parser encountered the legacy pre-loop '@' operator. The 'while (cond) do { body }' syntax is now the canonical while-loop form.",
    resolution:
      "Replace '(cond) @ { body }' with 'while (cond) do { body }'. For bounded loops, use 'do(limit: N) { body } while (cond)'.",
    examples: [
      {
        description: 'Legacy pre-loop syntax',
        code: '0 -> ($ < 3) @ { $ + 1 }',
      },
    ],
  },

  // Legacy loop syntax: post-loop @ (RILL-R080)
  {
    errorId: ERROR_IDS.RILL_R080,
    category: 'runtime',
    description: 'Legacy post-loop @ syntax',
    messageTemplate: 'Migration error: use `do { body } while (cond)`',
    cause:
      "The parser encountered the legacy post-loop '@' operator. The 'do { body } while (cond)' syntax is now the canonical do-while form.",
    resolution:
      "Replace '@ { body } ? (cond)' with 'do { body } while (cond)'. For seeded loops, pipe the seed: 'seed -> do { body } while (cond)'.",
    examples: [
      {
        description: 'Legacy post-loop syntax',
        code: '0 -> @ { $ + 1 } ? ($ < 3)',
      },
    ],
  },

  // Legacy loop syntax: bare ^(limit:) annotation (RILL-R081)
  {
    errorId: ERROR_IDS.RILL_R081,
    category: 'runtime',
    description: 'Legacy ^(limit:) loop annotation syntax',
    messageTemplate: 'Migration error: use `do(limit: N) { body }`',
    cause:
      "The parser encountered the legacy '^(limit: N)' annotation form for loop limits. The 'do(limit: N)' construct option is now the canonical syntax.",
    resolution:
      "Replace '^(limit: N) @ { body }' with 'do(limit: N) { body } while (cond)' or 'while (cond) do(limit: N) { body }'.",
    examples: [
      {
        description: 'Legacy limit annotation in expression position',
        code: '(^(limit: 10) 0)',
      },
    ],
  },

  // Timeout block errors (RILL-R082, RILL-R083)
  {
    errorId: ERROR_IDS.RILL_R082,
    category: 'runtime',
    description: 'Total wall-time timeout exceeded',
    messageTemplate: 'timeout(total) exceeded after {durationMs}ms',
    cause:
      'The timeout(total: duration) block body did not complete within the wall-time bound.',
    resolution:
      'Recover via guard { timeout(total: d) { body } } ?? fallback. Increase duration or optimize body.',
    examples: [
      {
        description: 'Total timeout expires',
        code: 'use<ext:app> => $app\ntimeout(total: duration("500ms")) { $app.slow() }',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R083,
    category: 'runtime',
    description: 'Idle inactivity timeout exceeded',
    messageTemplate: 'timeout(idle) exceeded: no activity for {durationMs}ms',
    cause:
      'The timeout(idle: duration) block saw no stream chunk and no host call return within the idle bound.',
    resolution:
      'Recover via guard { timeout(idle: d) { body } } ?? fallback. Increase the idle duration, or make the body read stream chunks or call the host more often.',
    examples: [
      {
        description: 'Idle timeout expires',
        code: 'use<ext:app> => $app\ntimeout(idle: duration("200ms")) { $app.hang() }',
      },
    ],
  },

  {
    errorId: ERROR_IDS.RILL_R084,
    category: 'runtime',
    description: 'Invalidation code outside the core error set',
    messageTemplate: 'cannot invalidate with {detail}',
    cause:
      'invalidate() (or an equivalent host-boundary call) was given a code outside the closed core error set. "ok" is reserved for the valid-value sentinel, and a host cannot add codes of its own.',
    resolution:
      'Use a core error code such as #INVALID_INPUT or #UNAVAILABLE, and carry the specifics in message or provider. To return a valid value, do not invalidate it.',
    examples: [
      {
        description: 'Host attempts to invalidate with the reserved "ok" code',
        code: '# Host code: ctx.invalidate(error, { code: "ok", provider: "host" })  # rejected',
      },
      {
        description: 'Host attempts to invalidate with a code it invented',
        code: '# Host code: ctx.invalidate(error, { code: "PAYMENT_FAILED", provider: "host" })  # rejected',
      },
    ],
  },

  {
    errorId: ERROR_IDS.RILL_R085,
    category: 'runtime',
    description: 'Host function broke the host contract',
    messageTemplate: "Host function '{functionName}' {detail}",
    cause:
      'Two causes share the message template, each supplying its own {detail}. First, a host callable has no usable parameter declaration (missing, not an array, or holding a non-object entry) because it was built by hand instead of with callable() or toCallable; the detail reads "has no parameter declaration; build callables with toCallable or callable()" or "declares a malformed parameter at index N; ...". Second, a host function returned a JavaScript value that has no representation in the rill value model, such as undefined, null, a symbol, a bigint, a plain function, a Date, a Set, or a non-plain class instance. The value may have been nested inside a returned array or plain object. The value a host stream chunk or a host iterator step holds is checked the same way.',
    resolution:
      'Build every callable with callable() or toCallable, or register it with the { signature, fn } shorthand, so it carries a parameter declaration. For an invalid return value, convert the returned value to a rill-representable shape (primitive, dict, list, tuple, atom, datetime, duration, or callable) before returning it from the host function.',
    examples: [
      {
        description: 'Host function returns an unsupported JavaScript value',
        code: 'returns_date()  # The host function returned a Date',
      },
      {
        description: 'Hand-built callable without a parameter declaration',
        code: '$hand_built()  # Built by hand instead of with callable()',
      },
    ],
  },

  {
    errorId: ERROR_IDS.RILL_R086,
    category: 'runtime',
    description: 'Wildcard policy rule declares transforms',
    messageTemplate:
      'Wildcard rule "*" on extension {extension} cannot declare in/out transforms',
    cause:
      'A "*" policy rule carried in or out entries. Wildcard rules are access-control only, because one transform signature cannot fit every method it would wrap.',
    resolution:
      'Drop the in/out entries from the "*" rule and declare transforms on the specific methods that need them.',
    examples: [
      {
        description: 'Wildcard rule declares an out transform',
        code: '# policy: { "kb": { "*": { "access": "deny", "out": ["filter.redact"] } } }',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R087,
    category: 'runtime',
    description: 'Transform reference cannot be resolved',
    messageTemplate:
      'Transform reference {reference} cannot be resolved: {reason}',
    cause:
      'A policy in/out entry named a transform that is missing from the mounted extensions, is not written as "extension.method", or does not name a callable.',
    resolution:
      'Write the reference as "extension.method", mount the extension that provides it, and confirm the named member is a callable.',
    examples: [
      {
        description: 'Transform reference naming an unmounted extension',
        code: '# policy: { "kb": { "search": { "access": "allow", "out": ["filter.redact"] } } }  # No "filter" extension mounted',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R088,
    category: 'runtime',
    description: 'Call denied by policy',
    messageTemplate: 'Call to {path} denied by policy',
    cause:
      'The dispatch-boundary filter matched a rule whose access is "deny", or matched a policed extension whose method could not be identified.',
    resolution:
      'Recover with guard { ... }, then apply ?? to the guarded result, or grant the method an "access": "allow" rule in the host policy.',
    examples: [
      {
        description: 'Denied call',
        code: 'use<ext:kb> => $kb\n$kb.delete()  # Policy denies kb.delete',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R089,
    category: 'runtime',
    description: 'Policy transform cycle detected',
    messageTemplate:
      'Policy transform cycle detected: {reference} is already running',
    cause:
      'A policy transform re-entered itself, directly or through another policed method whose own transforms call back into it.',
    resolution:
      'Break the cycle so a transform does not call a method whose in/out chain reaches that same transform.',
    examples: [
      {
        description: 'Transform that must not call back into its own method',
        code: 'use<ext:kb> => $kb\n$kb.search()  # The out transform filter.redact calls kb.search again',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_R090,
    category: 'runtime',
    description: 'Extension too large to brand for policy',
    messageTemplate:
      "Extension '{resource}' exceeds {limit} members and cannot be branded for policy",
    cause:
      'A use<scheme:resource> resolver returned a value with more members than the policy walk will visit. Branding every callable is what makes policy rules match, so a partial walk would leave the remainder silently unpoliced.',
    resolution:
      'Return a smaller extension value from the resolver, or split the extension across several resources that are resolved separately.',
    examples: [
      {
        description: 'Extension with more members than the policy walk visits',
        code: 'use<ext:kb> => $kb  # The kb extension has 10001 members and kb is policed',
      },
    ],
  },

  {
    errorId: ERROR_IDS.RILL_R091,
    category: 'runtime',
    description: 'Invalid host function signature',
    messageTemplate:
      "Invalid signature for function '{functionName}': {detail}",
    cause:
      'A host function definition carries a signature that cannot be registered. The signature string fails to lex, parse, or convert to a type structure (a `$name` type reference, a default or annotation value that is not a constant literal, and an interpolated string are all rejected); the definition supplies signature together with params or returnType; the signature is not a string; the description is not a string; the annotations field is not an object; or one annotation key is declared by more than one source, such as the signature and the annotations field.',
    resolution:
      'Fix the signature string so it reads fn(param: type, ...):return_type with parentheses and named params (an unnamed param is rejected), supply either signature or params and returnType but not both, write defaults and annotation values as constant literals, pass strings for signature and description, pass an object for annotations, and declare each annotation key in one place only.',
    examples: [
      {
        description: 'Signature string with an unclosed parameter list',
        code: '# Host code: { signature: "fn(x: string", fn }  # rejected',
      },
      {
        description: 'Signature combined with an explicit params list',
        code: '# Host code: { signature: "fn(x: string)", params: [], fn }  # rejected',
      },
    ],
  },

  // Check Errors (RILL-C0xx)
  {
    errorId: ERROR_IDS.RILL_C001,
    category: 'check',
    description: 'File not found',
    messageTemplate: 'File not found: {path}',
    cause: 'Specified file path does not exist in filesystem.',
    resolution:
      'Verify file path is correct, check file exists, or create the file if it should exist.',
    examples: [
      {
        description: 'Nonexistent file',
        code: 'rill-check missing.rill',
      },
      {
        description: 'Wrong file extension',
        code: 'rill-check script.txt  # Should be script.rill',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_C002,
    category: 'check',
    description: 'File unreadable',
    messageTemplate: 'File unreadable: {path}',
    cause: 'File exists but cannot be read (permission denied or IO error).',
    resolution:
      'Check file permissions, ensure read access, or verify file is not locked by another process.',
    examples: [
      {
        description: 'Permission denied',
        code: 'rill-check protected.rill  # File exists but no read permission',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_C003,
    category: 'check',
    description: 'Invalid configuration',
    messageTemplate: 'Invalid configuration: {details}',
    cause: 'Configuration file or options contain invalid values or structure.',
    resolution:
      'Fix configuration syntax, ensure all required fields are present, and values are of correct type.',
    examples: [
      {
        description: 'Invalid JSON in config',
        code: '# .rillrc.json contains malformed JSON',
      },
      {
        description: 'Unknown config option',
        code: '# Config contains unsupported option key',
      },
    ],
  },
  {
    errorId: ERROR_IDS.RILL_C004,
    category: 'check',
    description: 'Fix collision detected',
    messageTemplate: 'Fix collision detected for {location}',
    cause:
      'Multiple auto-fix rules attempt to modify the same source location.',
    resolution:
      'Apply fixes one at a time, or disable conflicting lint rules. Some fixes may need manual resolution.',
    examples: [
      {
        description: 'Overlapping fix ranges',
        code: '# Two rules try to fix same code section',
      },
    ],
  },
];

/**
 * Global error registry instance.
 * Read-only singleton initialized at module load.
 */
export const ERROR_REGISTRY: ErrorRegistry = new ErrorRegistryImpl(
  ERROR_DEFINITIONS
);

// ============================================================
// TEMPLATE RENDERING
// ============================================================

/**
 * Renders a message template by replacing placeholders with context values.
 *
 * Placeholder format: {varName}
 * Missing context values render as empty string.
 * Non-string values are coerced via String().
 * Invalid templates (unclosed braces) return template unchanged.
 *
 * @param template - Template string with {placeholder} syntax
 * @param context - Key-value pairs for placeholder replacement
 * @returns Rendered message with placeholders replaced
 *
 * @example
 * renderMessage("Expected {expected}, got {actual}", {expected: "string", actual: "number"})
 * // Returns: "Expected string, got number"
 *
 * @example
 * renderMessage("Hello {name}", {})
 * // Returns: "Hello "
 */
export function renderMessage(
  template: string,
  context: Record<string, unknown>
): string {
  let result = '';
  let i = 0;

  while (i < template.length) {
    const char = template.charAt(i);

    if (char === '{') {
      // Check if this is the start of a placeholder
      const nextChar = template[i + 1];
      if (nextChar !== '{') {
        // Find the closing brace
        let j = i + 1;
        while (j < template.length && template[j] !== '}') {
          j++;
        }

        // Check if we found a closing brace
        if (j >= template.length) {
          // Unclosed brace - return template unchanged
          return template;
        }

        // Extract placeholder name and render value
        const placeholderName = template.slice(i + 1, j);
        const value = context[placeholderName];

        // Render value: missing = empty string, non-string coerced via String()
        if (value === undefined) {
          result += '';
        } else {
          try {
            // oxlint-disable-next-line typescript/no-base-to-string -- template context values are arbitrary host data; a throwing toString is handled by the catch below
            result += String(value);
          } catch {
            // String() coercion failed - use default toString behavior
            result += Object.prototype.toString.call(value);
          }
        }

        // Move past closing brace. Each character is visited once (O(n) performance).
        i = j + 1;
        continue;
      }
    }

    // Regular character - append to result
    result += char;
    i++;
  }

  return result;
}

/**
 * Generates documentation URL for an error ID.
 *
 * Format: https://github.com/rcrsr/rill/blob/v{version}/docs/ref-errors.md#{errorId}
 * Error ID is lowercased in anchor.
 *
 * @param errorId - Error identifier (format: RILL-{category}{3-digit}, e.g., RILL-R001)
 * @param version - Semver version (format: X.Y.Z)
 * @returns Documentation URL, or empty string if inputs are invalid
 *
 * @example
 * getHelpUrl("RILL-R001", "0.4.1")
 * // Returns: "https://github.com/rcrsr/rill/blob/v0.4.1/docs/ref-errors.md#rill-r001"
 *
 * @example
 * getHelpUrl("invalid", "0.4.1")
 * // Returns: ""
 */
export function getHelpUrl(errorId: string, version: string): string {
  // Validate errorId format: RILL-{category}{3-digit}
  // Category is single letter (L=lexer, P=parse, R=runtime, C=check)
  const errorIdPattern = /^RILL-[LPRC]\d{3}$/;
  if (!errorIdPattern.test(errorId)) {
    return '';
  }

  // Validate version format: X.Y.Z (semver)
  const versionPattern = /^\d+\.\d+\.\d+$/;
  if (!versionPattern.test(version)) {
    return '';
  }

  // Build URL with lowercased errorId in anchor
  const anchor = errorId.toLowerCase();
  return `https://github.com/rcrsr/rill/blob/v${version}/docs/ref-errors.md#${anchor}`;
}
