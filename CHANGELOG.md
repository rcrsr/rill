# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## Unreleased

### Added

- **Map literals are literal defaults:** `r[defaults.literal]` now lists map literals, so `dict(m: map(string, number) = map["x": 1])` and `fn(m: map(string, number) = map["x": 1])` are written defaults, as the runtime and host signature strings already accepted. `formatRillLiteral` prints a map as a `map[...]` literal that parses back, and `generateManifest` keeps a map default. ([#666](https://github.com/rcrsr/rill/pull/666))
- **`formatDefaultLiteral` export:** `formatDefaultLiteral(value)` returns the literal text of a default, or `undefined` when the value has no rill literal form. The runtime and the language service's hover both print defaults through it. `introspectHandlerFromAST` returns list, dict, tuple, ordered, and map literal defaults as `defaultValue`, now typed `RillValue | undefined`. ([#666](https://github.com/rcrsr/rill/pull/666))
- **Lint rule `BLOCK_CAPTURE`:** The language service reports a bare block captured into a variable, `{ ... } => $x`, and a call on a variable captured from one when the block provably yields no function. The message names `fn { ... }` to store a function, or dropping the braces to bind the result. ([#659](https://github.com/rcrsr/rill/pull/659))
- **Pipe into a union:** `"5" -> union(number, string)` returns the value unchanged when it is a member, and the result is declared as the union, so a later `==` against a non-overlapping type halts `#TYPE_MISMATCH`. A value that is not a member halts `RILL-R036`, not `#TYPE_MISMATCH`: `true -> union(number, string)` halts, and so does `"5" -> union(number, list)`. Members are never tried in turn, so a string does not convert to the first number member. Piping into `$T` where `$T` holds a union behaves the same, and a union with one member reduces to it. A value written in a nested union position, a dict field, tuple position, or list element, comes back unchanged on a match, and a miss halts `RILL-R036` naming the position. A union that reduces to one member is that member wherever it appears, so it converts and fills defaults, nested too: `dict(x: union(dict(a: number), dict(a: number, b: number = 9)))` fills `b`. `dict[] -> union(dict(a: number = 1), dict(a: number = 1, b: number = 2))` gives `dict[a: 1, b: 2]`, while `dict[] -> union(dict(a: number = 1), string)` returns `dict[]`. A nested literal part or `fn(...)` part takes the same path, so it also stops hydrating and filling defaults, and a match comes back unchanged. ([#574](https://github.com/rcrsr/rill/issues/574), [#654](https://github.com/rcrsr/rill/pull/654))
- **Tuple `.len` and `.at` methods:** `.len` on a tuple returns its number of positions, so `tuple[1, "a"].len` is `2` and an `.entries` pair has `.len` 2. It halted `RILL-R003` before. `BUILTIN_METHODS.tuple` now lists `len` and `at`. `.at` already worked on a tuple, so only hover and completion change for it. ([#649](https://github.com/rcrsr/rill/issues/649), [#655](https://github.com/rcrsr/rill/pull/655))
- **Lint rules `ENTRIES_PAIR_AS_LIST`, `DISPATCH_SELECTOR_NOT_STRING`, `DISPATCH_MISSING_MEMBER`, and `DICT_KEY_SPELLING`:** `ENTRIES_PAIR_AS_LIST` (warning, `types`) flags an `.entries` result, a list of tuples, checked against `list(list)`, and flags a pair used with a list-only method, field read, or `-> dict`, since a pair is a tuple. `DISPATCH_SELECTOR_NOT_STRING` (warning, `types`) flags a number, bool, or atom selector piped into a dict dispatch table. `DISPATCH_MISSING_MEMBER` (warning, `conditionals`) flags a union-of-strings selector with no matching key and no default. `DICT_KEY_SPELLING` (info, `types`) flags a bare number or bool dict key, which is stored as a string. A literal quoted `"..."` key now counts as a static key in `MIXED_ELEMENT_TYPE_READ` and `PIPE_CONVERTS_INNER`. A duplicate key stays a parse error `RILL-P027`, and no checker rule covers it. `DICT_KEY_SPELLING` also flags each number or bool element of a multi-key list key, reported per element, since `dict[[0.50, 2]: "a"]` halts `RILL-R002`. The exported `ScriptFacts` type gains the required fields `declaredTypes`, `entriesVars`, and `entriesBodies`. ([#649](https://github.com/rcrsr/rill/issues/649), [#650](https://github.com/rcrsr/rill/issues/650), [#651](https://github.com/rcrsr/rill/issues/651), [#655](https://github.com/rcrsr/rill/pull/655))
- **Lint rules `PIPE_CONVERTS_INNER` and `PIPE_ZERO_PARAM_TARGET`:** `PIPE_CONVERTS_INNER` (info, `types`) flags a pipe into `list(T)`, `dict(...)`, or `tuple(...)` whose scalar parts convert, and suggests `-> :list(string)` to check without converting. `PIPE_ZERO_PARAM_TARGET` (warning, `closures`) flags a pipe target closure with no parameters, which halts `RILL-R045`. `ATOM_NOT_ERROR_CODE` now says the comparison halts `#TYPE_MISMATCH` and also fires on `.eq` and `.ne`. ([#564](https://github.com/rcrsr/rill/issues/564), [#566](https://github.com/rcrsr/rill/issues/566), [#567](https://github.com/rcrsr/rill/issues/567), [#652](https://github.com/rcrsr/rill/pull/652))
- **One-code `on:` filter:** `guard` and `retry` accept a single atom in `on:`, so `guard(on: #TIMEOUT) { ... }` and `retry(attempts: 3, on: #TIMEOUT) { ... }` work without `list[...]`. The `list[#A, #B]` form is unchanged. ([#577](https://github.com/rcrsr/rill/issues/577), [#583](https://github.com/rcrsr/rill/issues/583), [#588](https://github.com/rcrsr/rill/pull/588))
- **Fiddle context example:** Adds a Context Values example that reads the demo context with `use<context:key>`. ([#555](https://github.com/rcrsr/rill/pull/555))
- **Literal union members and union values:** A union is a type value written `union(...)`, and its members are types or string, number, bool, or atom literals. `union("c", "f") => $unit` captures a closed set, and `"c" -> :$unit` or `"c" => $x:$unit` reuses it. `union(string, #none)` mixes a type and a literal. A type member matches by type and a literal member matches by equality, so `"x" -> :union("c", "f")` halts `#TYPE_MISMATCH` with `expected union("c", "f"), got "x"`, and a capture annotated with the set that breaks it halts `#TYPE_MISMATCH`. `.signature` and every runtime message print members in canonical order: type members sort by name, then literals by kind (atom, bool, number, string) and by value, so `union(string, number)` prints `union(number, string)` and `union("f", "c")` prints `union("c", "f")`. `.name` is `"union"`. A union is a set: a member written twice, as in `union(string, string)`, halts `#INVALID_INPUT`, as does `union()` and a list, dict, tuple, or ordered literal member. A nested union merges into the outer one, a member that another member accepts is dropped, and a union left with one type member equals that type, so `union(string).signature` is `"string"`. A variable member must hold a type or halts `#TYPE_MISMATCH`. A bare `union` or `union[...]` is a parse error (`RILL-P003`). Host `signature` strings accept the same form, as in `fn(unit: union("celsius", "fahrenheit")):string`, and an invalid union fails registration with `RILL-R091`. `@rcrsr/rill` hosts see a `literal` `TypeStructure` variant inside a union. ([#558](https://github.com/rcrsr/rill/issues/558), [#590](https://github.com/rcrsr/rill/pull/590))
- **`error_code` type:** `error_code` is a built-in type that holds the 50 core error codes. `#TIMEOUT -> :error_code` passes and `#ok -> :error_code` halts `#TYPE_MISMATCH`. Every `.!code` value is a member of `union(#ok, error_code)`; `.!code.^type` reports it, printed `union(error_code, #ok)`, and `.!code.^effective` reports `atom`. A host `signature` may name the type, as in `fn(codes: list(error_code))`. ([#587](https://github.com/rcrsr/rill/issues/587), [#591](https://github.com/rcrsr/rill/pull/591))
- **Type value properties:** A type value exposes `.inner`, `.outer`, and `.defaults`. `.inner` returns what a type holds: `list(string).inner` is `string`, `dict(a: number).inner` is `dict[a: number]`, `tuple(string, number).inner` is `tuple[string, number]`, and `union("a", "b").inner` is `list["a", "b"]`. `.outer` returns the declared result of a function or stream type. `.defaults` lists the fields that declare a default, so `dict(a: string = "x", b: number).defaults` is `dict[a: "x"]`. A leaf type such as `string` has no `.inner` and halts `RILL-R003`; `string.?inner` is `false` and `$t.inner ?? any` recovers. ([#565](https://github.com/rcrsr/rill/issues/565), [#596](https://github.com/rcrsr/rill/pull/596))
- **Annotation presence check `.?^key`:** `$fn.?^timeout` yields `true` when the closure carries the annotation and `false` when it does not. On a value that is not a function it yields `false` instead of halting. It tests stored annotations only, so `$f.?^type` and `$f.?^effective` are `false` unless stored, although `.^type` and `.^effective` read. ([#621](https://github.com/rcrsr/rill/issues/621), [#638](https://github.com/rcrsr/rill/pull/638))
- **Lint rules `TUPLE_ONE_POSITION` and `MIXED_ELEMENT_TYPE_READ`:** `TUPLE_ONE_POSITION` (info, `types`) flags `tuple(T)` with one argument in a type position, since it now names exactly one position, and suggests `:tuple` or `list(T)`. `MIXED_ELEMENT_TYPE_READ` (info, `types`) flags `.^type` or `.^effective` read from a list literal of distinct compound shapes, or from the result of iterating a dict literal of distinct value shapes with `seq`, `fan`, `filter`, `acc`, `.values`, or `.entries`, since the read reports a union element type. ([#573](https://github.com/rcrsr/rill/issues/573), [#562](https://github.com/rcrsr/rill/issues/562), [#643](https://github.com/rcrsr/rill/pull/643))
- **Lint rules `TYPE_EXTRA_KEY` and `SIGNATURE_BARE_KEY`:** `TYPE_EXTRA_KEY` (warning, `types`) flags `:dict(...)` / `:?dict(...)` (and ordered, typed capture, typed closure parameter) on a statically known dict or ordered whose keys the type does not name, which now halts `#TYPE_MISMATCH` or yields `false`. `SIGNATURE_BARE_KEY` (warning, `types`) flags a `.signature` read compared with a string literal that spells a non-identifier key bare, which no longer matches because such keys print quoted. ([#572](https://github.com/rcrsr/rill/issues/572), [#581](https://github.com/rcrsr/rill/issues/581), [#654](https://github.com/rcrsr/rill/pull/654))
- **`formatFieldKey` export:** `@rcrsr/rill` exports `formatFieldKey(key)`, which prints a dict or ordered field key exactly as `formatStructure` does: bare for an identifier spelling, quoted for `true`, `false`, and every other key. The language service now imports it instead of keeping its own copy. ([#654](https://github.com/rcrsr/rill/pull/654))
- **`timeout` takes both limits:** `timeout(total: d, idle: d) { body }` bounds the body by a wall-time limit and an inactivity limit at once, and the first to fire halts with `#RILL_R082` (total) or `#RILL_R083` (idle). `timeout(total: d)` and `timeout(idle: d)` are unchanged. Before, naming both was a parse error. An empty `timeout()` now parses and arms no limit, so the block has no effect; the checker flags it with `TIMEOUT_TRIVIAL`. ([#580](https://github.com/rcrsr/rill/issues/580), [#644](https://github.com/rcrsr/rill/issues/644), [#645](https://github.com/rcrsr/rill/issues/645), [#647](https://github.com/rcrsr/rill/pull/647))
- **Lint rules `TIMEOUT_TRIVIAL`, `TEMPORAL_LITERAL`, and `EQUALITY_NO_OVERLAP`:** `TIMEOUT_TRIVIAL` (warning, `errors`) flags `timeout()` with no limit. `TEMPORAL_LITERAL` (warning, `types`) flags `duration("...")` and `datetime("...")` with a string literal that cannot parse, since the call halts `#INVALID_INPUT`. `EQUALITY_NO_OVERLAP` (warning, `types`) flags `==`, `!=`, `.eq`, and `.ne` in operator or pipe form, and `.has`, `.has_any`, and `.has_all` on a list literal of scalar literals, between statically known operands whose types never overlap, since the comparison now halts `#TYPE_MISMATCH`. It judges a collection literal by its kind alone. ([#580](https://github.com/rcrsr/rill/issues/580), [#560](https://github.com/rcrsr/rill/issues/560), [#579](https://github.com/rcrsr/rill/issues/579), [#647](https://github.com/rcrsr/rill/pull/647))
- **Language reference:** Adds the initial chapters of the normative language reference, with format, cross-reference, and hash-lock checks. ([#634](https://github.com/rcrsr/rill/pull/634))
- **Existence check with a computed selector `.?[expr]`:** `$d.?["a"]` and `$d.?[$k]` yield `true` when the key or index exists and `false` when it does not, the existence-check counterpart of `$c[expr]`. A non-string selector on a dict halts `#TYPE_MISMATCH`. ([#648](https://github.com/rcrsr/rill/pull/648))
- **Checker rules `COLLECTION_ARITY` and `DISPATCH_FN_ENTRY`:** `COLLECTION_ARITY` reports a `seq`, `fan`, `filter`, `sort`, `fold` or `acc` call whose block or `fn` literal argument takes too few parameters (halts `RILL-R045`) or requires too many (halts `RILL-R044`). Its default severity is error. `DISPATCH_FN_ENTRY` reports a dispatch table whose entry selected by a literal selector is a `fn` literal, which dispatch returns uncalled. Its default severity is warning. ([#659](https://github.com/rcrsr/rill/pull/659))
- **New exports `codeBlockShape`, `unnamedParamsRead` and `isUnnamedParamName`:** `@rcrsr/rill` exports three AST helpers. `codeBlockShape(node)` recognizes a code block through its wrappers (a bare block, a method-free postfix or pipe chain, a type assertion or check, or an annotation) and returns `{ block }`, or `undefined` when the node is not a code block. `unnamedParamsRead(body)` returns `0`, `1` or `2` for how many unnamed parameters (`$`, `$@`) a body reads. `isUnnamedParamName(name)` is true for `$` and `@`. ([#659](https://github.com/rcrsr/rill/pull/659))
- **Host signature strings accept every type and literal a script function type does:** A `signature` accepts `stream(T):R` and `ordered(...)` types, atom, list, dict, tuple, and ordered defaults, and any literal annotation value, as in `fn(tags: list(string) = list["a"], opts: dict(a: number) = dict[a: 1])` and `^(retries: 3) fn(url: string):string`. Before, these needed the explicit `params` form. A default or annotation value is still a literal: interpolation or a `$` variable fails registration with `RILL-R091`. ([#656](https://github.com/rcrsr/rill/issues/656), [#660](https://github.com/rcrsr/rill/pull/660))
- **Declared literals:** A written type followed by a value on the same line is one literal that carries the type as its declaration. `list(number)[1, 2] == list[1, 2]` is `true`, `union("a", "b") "a" => $x` makes `$x.^type.signature` `union("a", "b")`, and `list()[1] => $a` gives `$a.^type.signature` of `list(number)`. The value is checked against the type with the same matcher and message as `-> :T`, so `list(number)["a"]` halts `#TYPE_MISMATCH`, and a capture locks to the declared type, so `list(number)[] => $x` then `list["a"] => $x` halts `RILL-R001`. The bare kinds `list`, `list()`, and `list(any)` declare nothing. A declared literal is also a pipe target: `$i -> list(T)[...]`, `$i -> dict(...)[...]`, and `$i -> string "..."` check the literal, then dispatch it as a list, dict, or string target does, so a string target must read `$`: `"b" -> string "x{$}"` is `"xb"` and `"b" -> string "x"` halts `RILL-P031`; a declared dispatch table evaluates every entry. Targets that take no value, a number, bool, atom, tuple, or ordered, halt `RILL-P001`. ([#628](https://github.com/rcrsr/rill/issues/628))
- **Lint rule `SPACING_DECLARATION`:** (info, `formatting`) flags a space between a collection keyword or written type and its `[` (`list [1]`, `list(number) [1]`), and anything other than one space between a written type and a scalar or atom value (`string"x"`). Its fix removes the space before the bracket or sets the gap to one space. The language service registry holds 62 rules. ([#628](https://github.com/rcrsr/rill/issues/628))
- **Lint rules `DECLARED_TYPE_PROBE` and `ANY_CAPTURE_LOCK`:** `DECLARED_TYPE_PROBE` (info, `types`) flags `.^type` on a value declared with a union, or a collection holding one, since it reports the declared type and not the value's own; the fix rewrites the key to `.^effective`. `ANY_CAPTURE_LOCK` (error, `types`) flags a re-capture of a variable whose first capture is annotated `:any` with a value of another type, since `:any` locks to the first value's type and the re-capture halts `RILL-R001`. It also fires on list, dict, tuple, and ordered literals, as in `list[1] => $x:any` then `list["a"] => $x`, which halts `RILL-R001` because the first capture locks to `list(number)`. The exported `ScriptFacts` type gains the required fields `captureValueTypes` and `captureLiteralValues`, and `declaredTypes` now also records a plain capture of a declared value. ([#592](https://github.com/rcrsr/rill/issues/592), [#662](https://github.com/rcrsr/rill/pull/662))
- **Type value `.annotations`:** A `dict`, `ordered`, or `fn` type value exposes `.annotations`, a dict keyed by field or parameter name that holds each field's annotations. An unnamed `fn` parameter is keyed by its position, `"0"`. A field with no annotations, including one written with an empty `^()`, is left out, and the result is `dict[]` when no field has any. `.inner` stays plain, without annotations. Any other kind halts `RILL-R003`, including a tuple. `.?annotations` is `false` there, and `$t.annotations ?? dict[]` recovers. `fn(^(min: 0) x: number, y: string) { $x } => $f` then `$f.^type.annotations` is `dict[x: dict[min: 0]]`. ([#633](https://github.com/rcrsr/rill/issues/633), [#662](https://github.com/rcrsr/rill/pull/662))
- **Breaking: `map(K, V)` type and `map[...]` literal:** A map holds entries keyed by values of one scalar kind: `string`, `number`, `bool`, `atom`, `datetime`, `duration`, or `error_code`. A key is a value, not a name: a scalar literal, `$name`, `(expr)`, or a `[k1, k2]` list of keys that share the entry's value, so `map[404: "missing"]` and `map[#a: 1]` work and `map[a: 1]` halts `RILL-P001`. Two literal keys equal by value (`1` and `1.0`) halt `RILL-P027`, two equal computed keys halt `#INVALID_INPUT`, and keys of two kinds or a non-scalar key halt `#TYPE_MISMATCH`. A map has no reserved keys. `map[...]`, `$m[key]`, `.$k`, `.?[key]`, and `key -> $m` select by a key of the held kind, a negative number is a key and not an index from the end, and a held block runs with the key as `$`. A wrong key kind halts `#TYPE_MISMATCH`, an absent key halts `RILL-R009` and `??` recovers it, and `$m.a` halts `RILL-R003` while `$m.?a` is `false`. A map iterates, and `filter` and `seq` pass it, as one `dict[key: K, value: V]` per entry in insertion order, and two maps are equal when their entries are, in any order. `.inner` of `map(K, V)` is `tuple[K, V]` and of a bare `map` is `tuple[any, any]`. A `dict` converts to `map(string, V)` and a string-keyed map converts to a `dict`; every other source, and a map with any of the eight reserved dict method names (`len`, `first`, `empty`, `eq`, `ne`, `keys`, `values`, `entries`) as a key, halts `RILL-R036`. Spreading a map halts `RILL-R002` in a literal and `RILL-R001` in an argument list. `toNative` returns a JavaScript `Map` with atom keys by name. A variable that holds a list is a non-scalar key, not a multi-key list, and halts `#TYPE_MISMATCH`. An undeclared `map[]` treats any scalar selector as a missing key, and a declared empty map checks the selector against its key type. A map assertion `:map(K, V)` checks every key against `K` and every value against `V`, and an empty map has every `map(K, V)`. `@rcrsr/rill` exports the new token type `MAP_LBRACKET` for `map[`, and `SPACING_DECLARATION` now covers `map [`. A type-argument fault such as `map(list, number)` halts `#INVALID_INPUT`, and an outer type halts `RILL-P006`. Also changed: `map` is now a type name, so a bare host function named `map` stops resolving as a call; `.keys`, `.values`, and `.entries` accept a map; and the iteration source-kind message now lists map. See [Maps](docs/topic-maps.md). ([#663](https://github.com/rcrsr/rill/pull/663))
- **Breaking: tuple type `.defaults`:** `tuple(number, string = "x", bool = true).defaults` returns a map keyed by 0-based position of the elements that carry a default, here `map[1: "x", 2: true]`, and an empty map when none do. It halted `RILL-R003` before. Also changed: `.?defaults` is `true` on a tuple type, so `$t.defaults ?? x` no longer substitutes `x`. `.annotations` on a tuple type still halts `RILL-R003`. ([#663](https://github.com/rcrsr/rill/pull/663))
- **Sort a map:** `sort` over a map returns a map. Without a key function it orders the entries by key, so `map["b": 2, "a": 1] -> sort` is `map["a": 1, "b": 2]`. With a key function, `$` is the entry `dict[key: K, value: V]` and the result is ordered by the returned key. A map source no longer halts `RILL-R002` in `sort`. ([#663](https://github.com/rcrsr/rill/pull/663))
- **Host JavaScript `Map` becomes a rill map:** A host function that returns a JavaScript `Map` whose keys are scalars of one kind now produces a rill map. A `Map` with keys of mixed kinds, or with a non-scalar key, halts `RILL-R085`. It halted `RILL-R085` for every `Map` before. ([#663](https://github.com/rcrsr/rill/pull/663))
- **Map literal defaults in host signatures:** A host `signature` string accepts a `map[...]` default, as in `fn(opts: map(atom, number) = map[#a: 1])`. The default is a literal, so interpolation or a `$` variable fails registration with `RILL-R091`. ([#663](https://github.com/rcrsr/rill/pull/663))
- **Checker rules for maps `MAP_MISSING_KEY` and `MAP_NEGATIVE_INDEX`:** `MAP_MISSING_KEY` (info, `types`) flags a map literal checked against a closed key type, a union of literals such as `map(union(#a, #b), V)`, when the literal has no entry for a member, since reading that key halts `RILL-R009`. It fires at a declaration, `expr:T`, `-> :T`, and a typed capture, over a literal or a variable captured once from one. `MAP_NEGATIVE_INDEX` (info, `types`) flags `$m[-1]` on a variable captured once from a map literal that has no `-1` key, since a negative number selects a key, not a position from the end. `ScriptFacts` gains an additive `mapLiteralVars` field. The language service registry holds 64 rules. ([#663](https://github.com/rcrsr/rill/pull/663))

### Changed

- **Breaking: a `unix` count past the datetime range halts:** `datetime(...dict[unix: 100000000000000000000])` now halts `#INVALID_INPUT`, which `guard` catches, as a `year` past the range does. It yielded a datetime whose `.year` was not a number. ([#769](https://github.com/rcrsr/rill/pull/769))
- **Lint rule `GUARD_OVER_TRY_CATCH` fires on `.!code` comparisons only:** A condition that tests `.!`, `.!message`, or another status field no longer reports. ([#769](https://github.com/rcrsr/rill/pull/769))
- **Breaking: a null or undefined stream chunk or iterator step value halts `RILL-R085`:** A host stream chunk or host iterator step value that is `null` or `undefined` now halts `RILL-R085`, as a null function result does, and `guard` and `retry` do not catch it. A null chunk halted `#INVALID_INPUT`, which they caught. A null iterator value halted `RILL-R005` on `$`, and an undefined one was silently dropped. The whole chunk or step value is now checked as a function result is: a null, plain function, `Date`, `Set`, class instance, symbol, or bigint at any depth halts `RILL-R085`, a non-finite number halts `#INVALID_INPUT`, and a JavaScript `Map` converts to a rill map. `$s()` used to return the resolution value past a null, undefined, function, or non-finite chunk, and now halts. A `use<>` resolver that returns an iterator holding such a value halts `RILL-R056`, which `guard` catches. A halt under `$s()` also releases the stream, and a failing stream `dispose` no longer replaces the halt that caused the release. Every field of a step object is checked, not only `value`, so a host iterator with `cursor: null` or `error: undefined` halts `RILL-R085`; omit the field instead. ([#769](https://github.com/rcrsr/rill/pull/769))
- **Development tooling:** The language reference records decided but not yet built behavior as pending rules, with no runtime change. ([#714](https://github.com/rcrsr/rill/pull/714), [#747](https://github.com/rcrsr/rill/pull/747))
- **Breaking: an invalid condition, predicate result, or sort key raises the halt it holds:** An invalid value read by `!`, `&&`, `||`, `?`, `assert`, `while`, or `do ... while` halted `RILL-R002`, and one returned by a `filter`, `start_when`, or `stop_when` predicate or a `sort` key function halted with an error of that operator. Each now raises the halt the value holds, which `guard` catches when that halt is catchable. ([#702](https://github.com/rcrsr/rill/issues/702)) ([#769](https://github.com/rcrsr/rill/pull/769))
- **Breaking: a method call or read on an invalid value raises its halt, with or without `??`:** Every method now raises the held halt before it runs, where `($r).len` yielded `0` and `$r.first()` succeeded. A `??` default after a field, index, annotation, dispatch-path, or method access on an invalid value no longer recovers it, so `$r.name ?? "x"` raises as `$r -> .name ?? "x"` does. `$r ?? "x"` still yields the default, and `.!` still probes. ([#721](https://github.com/rcrsr/rill/issues/721)) ([#769](https://github.com/rcrsr/rill/pull/769))
- **Breaking: `guard` and `retry` catch only the halts no probe could have ruled out:** A halt now escapes `guard` and `retry` when a probe, a comparison, or the source text could have ruled it out: a type error or failed type assertion, an undefined name, a method the receiver's kind lacks, a binding or arity error, a broken type lock, a missing field or index, division by zero, a zero step or negative count, an invalid option, or a malformed type form. A computed `use<>` identifier that is not a string (`RILL-R057`) or has no `:` (`RILL-R058`) escapes too. So does every `RILL-R010`, including under `take`, `skip`, `batch`, `window`, `start_when`, and `stop_when`. `-> string`, interpolation, `.join`, and `error` with a value that has no string form halt `RILL-R036` and escape. These halts also escape: `error` (`RILL-R016`), a failed `assert` (`RILL-R015`), a circular `use<>` (`RILL-R055`), a halt that leaves a source module loaded by `use<>`, a host contract violation (`RILL-R074`, `RILL-R084`, `RILL-R085`), an auto-exception, and the `#DISPOSED` halt of an aborted or disposed run. Every other halt is still caught, including an invalid value a host function returns, a resolver that is missing or fails (`RILL-R054`, `RILL-R056`), a policy denial (`RILL-R088`), a policy transform cycle (`RILL-R089`), an extension too large to brand for policy (`RILL-R090`), a chunk whose type differs from the earlier chunks of an untyped stream (`#TYPE_MISMATCH`), a time bound (`RILL-R012`, `RILL-R082`, `RILL-R083`), a value past its range, and content that no probe can test, such as an unparsable number, datetime, duration, or atom name, an invalid regex pattern, or `json` of a value it does not carry. As a result `retry` no longer re-runs a body that halts on a script error, `pass(ignore_halts: true)` no longer suppresses one, and `timeout` lets it through. The `.?` existence checks are unchanged. An invalid value used where a type is checked (operand, key, receiver, call target, argument option, typed capture, or type reference) now halts with the error it holds rather than a type error, and `guard` catches it when that error is catchable. Spreading an invalid value into a call (`$f(...$b)`) now raises the error it holds, where a function with only default parameters ignored it. Remedy: check before the operation, with `:?type`, `.?name`, or a comparison, where a script relied on `guard` to recover. ([#681](https://github.com/rcrsr/rill/issues/681)) ([#769](https://github.com/rcrsr/rill/pull/769))
- **Breaking: host registration checks nested defaults:** `createRuntimeContext({ functions })` with explicit `params` now throws `RILL-R077` when a default nested inside a parameter or return type does not match its field type, at any depth: dict, ordered, and tuple fields, list elements, `fn` parameters and returns, union members, map keys and values, and stream chunks and returns. The message names the owner, then the field, as in `Invalid defaultValue for parameter 'p': Default value for field 'a' must be number, got string`; a fault in the function's return type reads `Invalid defaultValue in return type of function '<name>': ...`. Only a parameter's top-level default was checked before, so a host that registered such a function now fails at registration. ([#666](https://github.com/rcrsr/rill/pull/666))
- **`-> $x` is a pipe target in the grammar:** The `pipe-chain` production in the language reference and `docs/ref-grammar.ebnf` no longer lists a capture after `->`. Capture is written only with `=>`, and `v -> $x` evaluates `$x` as a target, halting `RILL-R005` when it is undefined, as the runtime already did. ([#666](https://github.com/rcrsr/rill/pull/666))
- **Error reference matches the runtime:** Every error registry example now raises the id it documents, and a test enforces it. `RILL-R014`, `RILL-R064`, `RILL-R065`, `RILL-R066`, and `RILL-R067` are marked retired and name what a script raises instead (`#R999`, `RILL-R038`, `RILL-R036`, `#INVALID_INPUT`). The `RILL-R077`, `RILL-R085`, `RILL-L003`, and resolver entries describe current behavior. ([#666](https://github.com/rcrsr/rill/pull/666))
- **Breaking: control statement options are a dict in parentheses:** `guard`, `retry`, `timeout`, `pass`, and the loop keyword `do` take their options as a dict between the keyword and the body, and the angle-bracket form halts `RILL-P025` with a message naming the parenthesized form. The spellings change as follows: `guard<on: #X>` is `guard(on: #X)`, `retry<limit: 3, on: #X>` is `retry(attempts: 3, on: #X)`, `timeout<total: d, idle: d>` is `timeout(total: d, idle: d)`, `pass<on_error: #IGNORE>` is `pass(ignore_halts: true)`, `pass<async: true>` is `pass(async: true)`, and `do<limit: N>` is `do(limit: N)`. The retry bound `limit` is now `attempts`, and `on_error: #IGNORE` is now `ignore_halts: true`. The options are checked as a dict against the keyword's options type, so an unknown option, a missing `attempts`, or a value of the wrong type halts `#TYPE_MISMATCH`, including a non-duration `total` or `idle` and a non-bool `async` or `ignore_halts`. Options take any order, and a value is an expression, as in `timeout(total: $limit)`. A written `on` atom outside the core set and a written `on: list[]` stay `RILL-P004`; a computed `on` is checked when it runs, so an empty list halts `#INVALID_INPUT` and a value outside the core set halts `#TYPE_MISMATCH`. A spread is accepted in `guard`, `pass`, and `timeout`, and a spread field or computed key that repeats another key halts `#INVALID_INPUT`. A spread of a non-dict halts `RILL-R002`. A written option that repeats halts `RILL-P027`. `limit` and `attempts` must be written positive integer literals, and `retry`, `do`, and `while ... do` reject a spread, a variable, computed, or multi-key entry, a computed bound, and zero with `RILL-P004`. An empty `keyword()` is legal for all five keywords, and a space before the `(` is legal, as in `retry (attempts: 3) { ... }`. `timeout` is recognized by what follows it, so a host function named `timeout` stays callable. The messages of `RILL-R079`, `RILL-R080`, `RILL-R081`, `RILL-R082`, and `RILL-R083` now name `do(limit: N)`, `timeout(total)`, and `timeout(idle)`. In the language service, `GUARD_BARE` no longer flags `guard(...$policy)`, `ON_LIST_SINGLE` also flags a bare `on: [#X]`, `GUARD_OVER_TRY_CATCH` names the parenthesized form, the new info rule `SPACING_OPTIONS` reports and fixes a space before the option list, and `timeout` is a keyword in semantic tokens. The language service registry holds 65 rules. In the core exports, `TOKEN_TYPES` loses `RETRY_LANGLE`, `DO_LANGLE`, `PASS_LANGLE`, and `TIMEOUT_LANGLE`, and `BUILTIN_ATOMS` loses `IGNORE`. On the AST, `GuardBlock`, `RetryBlock`, `PassBlock`, `WhileLoop`, and `DoWhileLoop` carry `options: DictNode | null`, `TimeoutBlock` carries `options: DictNode`, and `onCodes`, `RetryBlock.attempts`, and the loop `annotations` field are removed. The fiddle examples use the new spellings. ([#578](https://github.com/rcrsr/rill/issues/578), [#664](https://github.com/rcrsr/rill/pull/664))
- **Breaking: `dict(V)` and `ordered(V)` are removed:** A dict or ordered type names every field, so `dict(number)` and `ordered(string)` halt `RILL-P012` with a message naming `map(string, V)`; `dict(any)` is removed with them, and `dict(number = 1)` is now `RILL-P012` where it halted `#INVALID_INPUT`. Write `map(string, V)` for keyed data with one value type, or name the fields, as in `dict(a: number)`. Host function signature strings that use the uniform form fail the same way. The exported `TypeStructure` dict and ordered variants no longer carry `valueType`. ([#600](https://github.com/rcrsr/rill/issues/600), [#664](https://github.com/rcrsr/rill/pull/664))

- **Breaking: a negative number literal is a minus that touches its digit:** Only `-1` is a negative literal; `- 1` is not. Where an expression is allowed, `- 1` is still unary minus and yields `-1`, as in `- 1`, `list[- 1]`, and `$l[- 1]`, and `3 -1` and `3 - 1` stay `2`. Where only a literal is allowed, a spaced minus now halts parsing with `RILL-P001`: a parameter default (`fn(b: number = - 5)`), a dict key (`dict[- 1: "a"]`), an ordered key (`ordered[- 1: 1]`), a slice bound (`slice<- 2:>`), a `union(...)` member, and a type-argument literal default (`dict(a: number = - 1)`). `number - 1` is now subtraction on a type and halts `RILL-R002`, as `number - $x` does; `number -1` and `number-1` still declare `-1`. Remedy: write the minus against its digit, `-5`. The declaration grammar also narrows to a string, number, bool, atom, list, dict, tuple, or ordered value after a type.
- **Breaking: an element type carries no default:** A default on a list element type, as in `list(number = 1)`, or on a stream chunk or return type, as in `stream(number = 1)` or `stream(string, number = 1)`, now halts `#INVALID_INPUT` when the type is built, where it was type-checked and then silently dropped. No element is ever omitted, so the default never filled anything. Host signature strings reject the same forms with `RILL-R091`. ([#660](https://github.com/rcrsr/rill/pull/660))
- **Breaking: a variable locks to the full type of its first value:** The lock is the asserted or declared type the value carries, else its full inferred type, element and field types included. `list[1] => $x` then `list["a"] => $x` halts `RILL-R001`. A dict type is exact, so `dict[a: 1] => $x` rejects `dict[a: "x"]` and `dict[a: 1, b: 2]`. `tuple[1] => $x` rejects `tuple["a"]` and `tuple[1, 2]`. A function locks to its full `fn(...)` type, so a function with a different signature halts `RILL-R001`. Host variables lock the same way. An empty collection locks its unspecified form, so `list[] => $x` admits any list. Remedy: use a second name, or annotate the first capture with the wider type, `list[1] => $x:list(union(number, string))`. A hand-built `ScopeContext` must now supply `declaredLocks: new Set()`. ([#598](https://github.com/rcrsr/rill/issues/598), [#660](https://github.com/rcrsr/rill/pull/660))
- **Breaking: `use<id>:T` asserts the result:** The type after `use<id>` checks the resolved value or source module result as `-> :T` does; before, it was parsed and never checked. A mismatch halts `#TYPE_MISMATCH`. The result carries `T`, so `.^type` reports it and a capture locks to it. In `v -> use<id>:T`, a host-resolved value is asserted before the pipe acts on it, and a source module's result is asserted as the pipe's result. `fn(...)` matches exactly. ([#618](https://github.com/rcrsr/rill/issues/618), [#660](https://github.com/rcrsr/rill/pull/660))
- **Breaking: host signature strings follow scripts exactly:** A signature no longer accepts named tuple elements, as in `tuple(a: number)`, which fails registration with `RILL-R091`. Signature types and defaults now take the same conversion script type expressions use. ([#656](https://github.com/rcrsr/rill/issues/656), [#660](https://github.com/rcrsr/rill/pull/660))
- **`COLLECTION_ARITY` covers more operators:** The checker also reports a `start_when`, `stop_when`, `iterate`, or `chain` function that does not take exactly one argument. ([#659](https://github.com/rcrsr/rill/pull/659))
- **Breaking: syntax and name:** `fn` is the type of every function in every type position, and the fn literal `fn(x: number = 1):number { body }` replaces the `|params|` closure literal. Named parameters take a name, a type, and an optional default. Unnamed parameters bind `$` and `$@`, at most two, and `fn { body }` or `fn:T { body }` is typed by the unnamed parameters the body reads. The body is always a block on the same line, and a `^(...)` annotation may precede a fn literal or a fn parameter. Removed forms raise `RILL-P012` naming the fn form: the `|params| body` literal with paren or bare body, the `|x: T|:R` type literal, and the `closure` type name. `RILL-P028` is new and covers an unnamed parameter mixed with named ones, more than two unnamed parameters, and a default on an unnamed parameter. `RILL-P029` is new and covers a `fn()` body that reads `$` or `$@`, so a written zero-parameter function can no longer read `$`. `.inner` is an ordered for named parameters, a tuple for unnamed parameters, and `ordered[]` for `fn()`, and `.outer` is the result type, `any` when omitted. A parameter with a default and no type is now `any`: `fn(x = "d")` gives `x` the type `any` where the default's type was inferred. Host `signature` strings use `fn(...)` with parens and named parameters, and an unnamed parameter fails registration with `RILL-R091`. `toNative` prints `fn(...)`. `TypeStructure.kind` and `RillTypeName` rename `closure` to `fn`. `@rcrsr/rill` exports `FnTypeNode` and `formatTypeRef`, and no longer exports `ClosureSigLiteralNode` or `UseExprNode.closureAnnotation`. The language service rule codes `CLOSURE_BRACES` and `CLOSURE_BARE_DOLLAR` are removed, so a config that names either fails validation. The `use<..>:|params|` annotation is removed too and raises `RILL-P012`; write `use<..>:fn(params)`. A repeated named parameter, as in `fn(x: number, x: string)`, raises `RILL-P027` in a literal, a type, and a host signature, as a repeated `ordered` key does. `fn` takes a `$var` outer in every type position, so `$f -> :fn(x):$t` parses as `fn(x):$t { body }` does. A host signature default that interpolates, such as `fn(x: string = "a{1}")`, fails registration where it was truncated to its plain parts. A mismatched default names the parameter (`Default value for parameter 'x'`), and a parameter named after a reserved brand key such as `__rill_type` binds normally. Migrate `|x: number| { $x }` to `fn(x: number) { $x }`. ([#623](https://github.com/rcrsr/rill/issues/623), [#624](https://github.com/rcrsr/rill/issues/624), [#657](https://github.com/rcrsr/rill/pull/657))
- **Breaking: exact function-type matching:** A function matches a `fn` type only when names, parameter types, defaults, and the outer type are all equal. A function with an extra defaulted parameter, or a default the type omits, no longer matches. This reverses the 0.23.0 behavior where a function with defaulted parameters satisfied a type that omitted them. ([#623](https://github.com/rcrsr/rill/issues/623), [#624](https://github.com/rcrsr/rill/issues/624), [#657](https://github.com/rcrsr/rill/pull/657))
- **Breaking: a dict assertion is exact:** `:dict(a: number)` and `:?dict(a: number)` accept a dict only when every key is named by the type. `dict[a: 1, b: 2] -> :dict(a: number)` halts `#TYPE_MISMATCH` and `:?` yields `false`; before, extra keys passed. A bare `dict` and `dict()` stay open to any keys. A field with a default may be absent. Convert first with `-> dict(a: number)`, then `:dict(a: number)` passes. The same rule applies wherever a dict type is checked: closure and host function parameters (`RILL-R001`), closure returns, typed captures, destructure types, stream chunk and return types, nested dict fields, `list(dict(...))` elements, and union members. A union that holds a narrow and a wide dict member reduces to the wide member in either written order, so `union(dict(a: number), dict(a: number, b: number = 9))` prints only the wide dict. A key that matches an inherited name is no longer taken as present, so `dict[] -> :?dict(toString: number = 1)` is `true`. Equality against a declared dict reads the same rule, and the checker flags a literal that fails the exact rule with `TYPE_EXTRA_KEY`. ([#572](https://github.com/rcrsr/rill/issues/572), [#654](https://github.com/rcrsr/rill/pull/654))
- **Breaking: a declared operand no longer lets a one-sided dict key pass `==`:** `==`, `!=`, `.eq`, `.ne`, `.has`, `.has_any`, and `.has_all` judge dict overlap by the same rule whether or not an operand carries a declared type. `dict[a: 1] => $x:dict(a: number)` then `$x == dict[a: 1, b: 2]` halts `#TYPE_MISMATCH` where it gave `false`; a defaulted field, as in `dict(a: number, b: number = 0)`, still compares without a halt. ([#653](https://github.com/rcrsr/rill/issues/653), [#654](https://github.com/rcrsr/rill/pull/654))
- **Breaking: a bare bracket dict accepts every `dict[...]` entry:** `[...$d, b: 2]`, `[$k: 1]`, `[("a" -> .upper): 2]`, reserved-word keys such as `[while: 1]`, and `[list["a", "b"]: 1]` now build dicts equal to their `dict[...]` forms; before, each was a parse error (`RILL-P001`, or `RILL-P004` for a reserved-word key). Because `$x:` and `(expr):` now read as keys, `[$x:number]` is a dict, not a list holding an asserted value; write `[($x:number)]` or `list[$x:number]` for the list. A bracket of only spreads, `[...$a]` or `[...$a, ...$b]`, stays a list, so a spread-only dict is written `dict[...$d]`. `[]` is the empty list, `[:]` the empty dict, and a bracket mixing positional and keyed entries halts `RILL-P001`. ([#654](https://github.com/rcrsr/rill/pull/654))
- **Defaults in signatures print in the keyword spelling:** the exported `formatRillLiteral`, and every signature that prints a list or dict default through it, now writes `list[...]`, `list[]`, `dict[...]`, and `dict[]`, and lists dict keys in UTF-16 order, matching `-> string`. `dict(a: dict(x: number) = dict[x: 1]).signature` prints `dict(a: dict(x: number) = dict[x: 1])` and an empty dict default prints `dict[]`; before, they printed `[x: 1]` and `[:]`. Value printing through `-> string`, interpolation, and `log` already used the keyword spelling and is unchanged. ([#654](https://github.com/rcrsr/rill/pull/654))
- **Breaking: dict and ordered types take every key spelling:** A `dict(...)` or `ordered(...)` type field accepts every static key a dict literal accepts: a quoted string, a number, a negative number, `true`, `false`, and reserved words such as `while`. `dict("a b": number)` and `dict(1: number)` now parse; `dict(1: number)` names the string key `"1"`. Signatures, manifests, hover text, and `PIPE_CONVERTS_INNER` messages print a key not spelled as an identifier or reserved word, and `true` and `false`, in quotes, so `dict("a b": number)` and `ordered["a b": 1]` print in a form that parses back; before, they printed the key bare. The `createTestContext` mock now quotes the keys `true` and `false` in the source it generates. A repeated key in a dict or ordered literal or type, including a host signature string, halts `RILL-P027` at parse time; before, the last one won in a type. A quoted key containing `{{` or `}}` now stores the single brace, as a string value does. `TUPLE_ONE_POSITION` messages also quote non-identifier keys, print `stream(T):U`, and quote string members in rill form, `generateManifest` escapes function names so the manifest always parses, and hover renders string literal type members with rill escaping. `SIGNATURE_BARE_KEY` flags a `.signature` comparison against the old bare spelling. ([#581](https://github.com/rcrsr/rill/issues/581), [#654](https://github.com/rcrsr/rill/pull/654))
- **Breaking: `->` into a parameterized type converts each part, and a block or string pipe target must read `$`:** `list[1, 2] -> list(string)` gives `list["1", "2"]` and `dict[a: 1] -> dict(a: string)` gives `dict[a: "1"]`; `list`, `dict`, `ordered`, and `tuple` targets convert each element, field, or position. A part that cannot convert halts `RILL-R038`, as in `list["1", "x"] -> list(number)`, naming the element. Inside a conversion a miss on a nested union, literal, or `fn(...)` part halts `RILL-R036` where it halted `#TYPE_MISMATCH`, and a nested `any` passes the part through; `:` still halts `#TYPE_MISMATCH`. A block or string pipe target that never reads `$` halts `RILL-P031`, and a call with no arguments does not read it, so `5 -> { f() }` and `5 -> "x{f()}"` halt `RILL-P031`, and a list or dict literal target that reads `$` at its top level halts `RILL-P030`; write `3 -> { list[$, $] }`. A `$` inside a conditional, guard, retry, timeout, or pass body within an argument of `-> f(args)` now counts as written, so nothing is prepended, and a `$` inside a nested pipe target within an argument, as in `5 -> f(2 -> g($))`, no longer counts, so the operand is prepended. ([#566](https://github.com/rcrsr/rill/issues/566), [#567](https://github.com/rcrsr/rill/issues/567), [#652](https://github.com/rcrsr/rill/pull/652))
- **Breaking: a call with no arguments receives no implied `$`:** `f()`, `$f()`, and `$d.m()` pass only the arguments written, in a `seq`, `fan`, `filter`, `fold`, or `sort` body, a conditional branch, `guard`, `retry`, `timeout`, `pass`, `do-while`, or a dispatch block. A function that needs a value halts `RILL-R044`, and a default parameter takes its default. Write `$f($)` to pass `$`. This reverses the 0.20.0 behavior. ([#567](https://github.com/rcrsr/rill/issues/567), [#652](https://github.com/rcrsr/rill/pull/652))
- **Breaking: `v -> .m()` on a dict-held function no longer passes `v`:** the method receives only the arguments written, so a function that needs the value halts `RILL-R044`. Write `v -> .m($)`. ([#567](https://github.com/rcrsr/rill/issues/567), [#652](https://github.com/rcrsr/rill/pull/652))
- **Breaking: a function used as an operator operand is not invoked:** a closure operand of every operator halts: arithmetic (including `%`), negation, `!`, `&&`, `||`, `<`, `>`, `<=`, and `>=` halt `RILL-R002` with the operator's type error, and `==` and `!=` halt `#TYPE_MISMATCH`, where the function ran and its result was used. Property-style callables are unchanged. ([#567](https://github.com/rcrsr/rill/issues/567), [#652](https://github.com/rcrsr/rill/pull/652))
- **Breaking: `v -> use<...>` acts on a host-resolved value like a variable:** a callable is called with `v`, a dict or list selects by `v`, and a type value converts `v`. A value of no target kind halts `RILL-R002`, as in `cannot pipe into use<host:value>: it holds a string`, where it was returned unchanged. A source module's result is returned as-is, even a function, where a function result was called with `v`. ([#567](https://github.com/rcrsr/rill/issues/567), [#652](https://github.com/rcrsr/rill/pull/652))
- **Breaking: a declared literal union is a closed set:** a value outside a declared string, number, or bool literal union halts `#TYPE_MISMATCH` in `==`, `!=`, `.eq`, `.ne`, and `.has`, and `.has_any` and `.has_all` judge each candidate. Two declared literal sets with no common member halt, and `structureOverlaps` treats distinct literals of one kind as non-overlapping. Comparing `.!code` with an atom outside the error set halts, so `$r.!code == #MY_ERROR` fails where it was `false`. Closed-set checks apply only when an operand carries a declared set. ([#564](https://github.com/rcrsr/rill/issues/564), [#652](https://github.com/rcrsr/rill/pull/652))
- **Breaking: a zero-parameter callable as a pipe target halts `RILL-R045`:** `3 -> $f` where `$f` is `fn() { 1 }` halts with `Function expects 0 arguments, got 1`, the same as `$f(3)`, where the piped value was silently dropped or bound to `$`. The same holds for `-> $d.f`, `-> use<...>`, an inline `fn() { ... }`, `-> $h()`, and zero-parameter host and built-in functions. Property-style callables are unchanged. ([#567](https://github.com/rcrsr/rill/issues/567), [#652](https://github.com/rcrsr/rill/pull/652))
- **Breaking: `timeout(idle:)` restarts on activity, and a time limit has a fixed length and a ceiling:** `timeout(idle: d)` restarts on activity, a stream chunk arriving or a host function call returning, including the idle limit of every enclosing `timeout`; before, nothing reset it and it behaved like `total`. A duration with a months part (`duration("1mo")`) halts `#INVALID_INPUT` for `total`, `idle`, `debounce`, `throttle`, `sample`, and `batch`'s `idle_flush`, since it has no fixed length. A `total` or `idle` limit above 2147483647 ms, about 24.8 days, halts `#INVALID_INPUT`. ([#580](https://github.com/rcrsr/rill/issues/580), [#644](https://github.com/rcrsr/rill/issues/644), [#645](https://github.com/rcrsr/rill/issues/645), [#647](https://github.com/rcrsr/rill/pull/647))
- **Breaking: equality between types that cannot overlap halts `#TYPE_MISMATCH`:** `==`, `!=`, `.eq`, `.ne`, `.has`, `.has_any`, and `.has_all` halt when the operand types cannot overlap, so `1 == "a"` halts where it yielded `false`. Overlapping types still compare by value: `list[] == list[1]` is `false` and runs, because an empty list overlaps a list of numbers. A dict compares by shape, so `dict[a: 1] == dict[b: 1]` halts; a declared operand follows the same overlap rule as an inferred one, as the entry on one-sided dict keys under a declared operand states. An operand is judged on the type it carries, and an element read from an undeclared list carries its own type, so `list[1, "a"] -> filter({ $ == "a" })` halts on `1`. Declare the list to compare across its types: `list[1, "a"] => $l:list(union(number, string))`, then `$l -> filter({ $ == "a" })` yields `list["a"]`. Mixed-shape dicts follow the same rule: `list[dict[a: 1], dict[b: 2]] -> seq({ $ == dict[a: 1] })` halts on the second element, and declaring the list as `list(dict)` compares across both. `.has` checks the sought value against the list's element type, so `list[1, "a"] -> .has("a")` is `true`. Compare values of one type. ([#560](https://github.com/rcrsr/rill/issues/560), [#647](https://github.com/rcrsr/rill/pull/647))
- **Breaking: a halt inside a source module passes through `use<>` and `guard`:** A halt raised while a module loaded by `use<>` runs now propagates out of `guard` and `retry` around the `use<>`, where `guard { use<module:m> }` caught a catchable halt from the module body. `RILL-R055` (circular resolution) is now fatal where it was catchable. `RILL-R054` (no resolver) and `RILL-R056` stay catchable at the `use<>` site, `RILL-R058` does not, and `RILL-R056` now also covers a source that fails to parse, which halted uncatchably before. ([#619](https://github.com/rcrsr/rill/issues/619), [#647](https://github.com/rcrsr/rill/pull/647))
- **Breaking: `duration()` parses its printed form, and a positional number halts `RILL-R001`:** `duration("500ms")` and `duration("1h30m")` parse the printed form, and named components come from `duration(...dict[ms: 500])`. The `ms` count alone may be a decimal, as in `duration("1s500.5ms")`, and a fractional count prints without noise: `duration(...dict[ms: 1000.3]) -> string` is `"1s0.3ms"`. A string piped into `duration` parses the same way and halts the same way, so `"500ms" -> duration` equals `duration("500ms")`, and `$d -> string` returns the printed form. A number or dict piped into `duration` still halts `RILL-R036`. `duration(0, 0, 0, 0, 0, 0, 500)` now halts `RILL-R001`; write `duration("500ms")`. A string that is not in printed form halts `#INVALID_INPUT`, as does a duration with a component above 2^53-1, so the printed form always parses back. ([#579](https://github.com/rcrsr/rill/issues/579), [#646](https://github.com/rcrsr/rill/issues/646), [#647](https://github.com/rcrsr/rill/pull/647))
- **Breaking: `tuple(T)` names exactly one position:** `tuple(number)` is a tuple of one number, as `tuple[1].^type` already printed, where it meant a tuple of any length. `tuple[1, 2] -> :?tuple(number)` is now `false`, `tuple[1, 2] -> :tuple(number)` halts `#TYPE_MISMATCH`, and `tuple[1, 2, 3] -> tuple(number)` yields `tuple[1]`. Write `list(number)` for a sequence of any length and the bare `tuple` for any tuple. The exported `TypeStructure` tuple variant no longer carries `valueType`; a one-position tuple is `{ kind: 'tuple', elements }` with `elements` of length 1. ([#573](https://github.com/rcrsr/rill/issues/573))
- **Breaking: an empty dict, tuple, or ordered literal infers the unspecified type:** `dict[].^type == dict()` is now `true`, as `list[].^type == list()` already was, and the type prints `dict`, `tuple`, or `ordered` instead of `dict()`, `tuple()`, or `ordered()`. Every unspecified container type now prints as its bare name, however it was written or inferred: `list[].^type`, `list()`, and `list(any)` print `list`, and `stream(any):any` prints `stream`. A host parameter description and editor hover print the same way. ([#622](https://github.com/rcrsr/rill/issues/622))
- **Breaking: one type form, `name(inner):outer`:** Empty parentheses mean unspecified, so `list()` equals `list(any)`, `dict()` equals `dict`, and `tuple()` equals `tuple`. An outer type attaches only to `stream`, after the parentheses or a bare name: `stream:number` is `stream(any):number`. Inside parentheses `name:` still starts a named field, so `dict(stream: number)` keeps its field named `stream`. `list:string`, `list(number):string`, `dict(a: number):string`, `tuple(number):string`, `ordered(a: number):string`, and `union(string):string` halt `RILL-P006`. A host `signature` string with the same form fails registration with `RILL-R091`. ([#622](https://github.com/rcrsr/rill/issues/622))
- **Breaking: a mixed list literal infers a union element type:** `list[1, "a"]` no longer halts `RILL-R002`; its type is `list(union(number, string))`, and `list["a", 1].^type == list[1, "a"].^type` is `true`. Nested mixes report a union where they reported a bare `list` or `dict`: `list[list[1], list["a"]].^type.signature` is `"list(union(list(number), list(string)))"`. `list[1, "a"] -> :list(number)` halts `#TYPE_MISMATCH` at the assertion. `commonType` returns `null` when two types share none. `inferStructure` returns the union instead of throwing `RILL-R002` on mixed elements. Differing dicts or ordereds infer a union of shapes, so `list[dict[a: 1], dict[b: 2]]` is `list(union(dict(a: number), dict(b: number)))`, independent of element order and count, and `commonType` returns `null` for them. ([#562](https://github.com/rcrsr/rill/issues/562))
- **Breaking: an interpolation is its own scope:** `"{5 => $q}"` no longer binds `$q`, and reading `$q` after the string halts `RILL-R005`. Capture the value before the string. ([#617](https://github.com/rcrsr/rill/issues/617), [#642](https://github.com/rcrsr/rill/pull/642))
- **Breaking: functions, iterators, and vectors have no string form:** `-> string`, interpolation, and `.join` of a function or iterator halt `RILL-R036`, where they yielded `type(fn)` or `type(iterator)`. A list, dict, tuple, or ordered that holds one at any depth halts the same way, so `"{list[$f]}"` no longer yields `list[type(fn)]`. Read `.^type` instead. A vector halts the same way: `$v -> string` no longer yields its printed form, and interpolating one halts `RILL-R036` where it halted `RILL-R003`. `-> string` on a collection holding a datetime or duration halts `RILL-R036`, as `datetime -> string` does; `duration -> string` alone yields its printed form, and interpolation and `.join` still print both. A stream keeps its `type(stream)` string form. `log` still prints `type(fn)` and `type(iterator)`. ([#605](https://github.com/rcrsr/rill/issues/605), [#642](https://github.com/rcrsr/rill/pull/642))
- **Breaking: an invalid value halts when interpolated or written into a collection literal:** a list, dict, tuple, or ordered literal rejects it. Recover first with `??` or test `$r.!`. ([#612](https://github.com/rcrsr/rill/issues/612), [#642](https://github.com/rcrsr/rill/pull/642))
- **Breaking: tuple and ordered variables are pipe targets, and a variable that holds no target halts naming it:** `1 -> $t` and `"b" -> $o` select by index and by key, where both halted `RILL-R002`. `3 -> $n` halts `RILL-R002` with `cannot pipe into $n: it holds a number`, where the message was `Cannot dispatch to number`. The error id is unchanged, so tools that match the message text must update. ([#630](https://github.com/rcrsr/rill/issues/630), [#641](https://github.com/rcrsr/rill/pull/641))
- **Breaking: a piped value is the first argument of a script function call:** `3 -> $h(4)` calls `$h(3, 4)`, as built-in and host calls already did. Before, it ignored the piped value and called `$h(4)`, or halted `RILL-R044` when `$h` needed a second argument. `3 -> $h($, 4)`, `3 -> $h`, and a call with a spread argument such as `3 -> $h(...$t)` are unchanged. A one-parameter `3 -> $f(4)` now halts `RILL-R045` with `Function expects 1 argument, got 2`. ([#625](https://github.com/rcrsr/rill/issues/625), [#641](https://github.com/rcrsr/rill/pull/641))
- **Breaking: tuples and ordereds are collection sources, and fan, filter, and sort halt past 10,000 elements:** `seq`, `fan`, `filter`, `fold`, `acc`, and `sort` accept a tuple, which iterates like a list, and an ordered, which iterates entries shaped `[key:, value:]` in insertion order. `sort` over an ordered returns an ordered and over a tuple returns a list. `destruct<>`, `slice<>`, and list spread accept a tuple, and keyed `destruct<>` accepts an ordered; a stream or iterator no longer destructures. `fan`, `filter`, and `sort` over more than 10,000 elements now halt fatally with `RILL-R010`. Any other source halts `RILL-R002`: `sort` over a datetime, duration, or vector was `#TYPE_MISMATCH`, and a vector was `RILL-R003` in the other operators. Each message names the source kind. `seq`, `fold`, and `acc` now check the source length before the body runs, so `break` no longer stops a list, string, tuple, ordered, or dict over 10,000 elements early; streams and iterators still pull lazily. `debounce`, `throttle`, and `sample` now reject tuple, ordered, string, and dict input with `#INVALID_INPUT`. ([#613](https://github.com/rcrsr/rill/issues/613), [#614](https://github.com/rcrsr/rill/issues/614), [#615](https://github.com/rcrsr/rill/issues/615), [#640](https://github.com/rcrsr/rill/pull/640))
- **Breaking: a typed capture that fails its type halts `#TYPE_MISMATCH`:** `true => $x:union(string, number)` and `"a" => $x:number` now halt `#TYPE_MISMATCH` with `Type assertion failed: expected number, got string`. A capture that breaks an existing type lock keeps `RILL-R001`. Neither halt is catchable. ([#569](https://github.com/rcrsr/rill/issues/569), [#638](https://github.com/rcrsr/rill/pull/638))
- **Breaking: an existence check tests only its own step:** `$d.x.?y` with `x` missing now halts `RILL-R009`, as `$d["x"].?y` and `$l[5].?y` already did, where it yielded `false`. `$d.?x` still yields `false`. Test each step, as in `$d.?x && $d.x.?y`, or recover with `??`. ([#637](https://github.com/rcrsr/rill/issues/637), [#638](https://github.com/rcrsr/rill/pull/638))
- **Breaking: a missing `.^description` halts `RILL-R008`:** `$f.^description` on a function with no description now halts like any other missing annotation, where it returned `""`. Write `$f.^description ?? ""` to keep the old result, or test with `$f.?^description`. ([#636](https://github.com/rcrsr/rill/issues/636), [#638](https://github.com/rcrsr/rill/pull/638))
- **Breaking: `??` recovers only the last step of an access chain:** `$d.x.y ?? 0` with `.x` missing now halts `RILL-R009`, and so do `$d.b[1] ?? 0` with `.b` missing and `$d[$d.zz] ?? 0` with `.zz` missing. A miss on the right-most step, whether a field, an annotation, or a bracket, is still recovered. An existence check is a step too, so `$d.x.?b ?? 0` with `.x` missing halts `RILL-R009` (`RILL-R008` for a missing annotation). A wrong key type still halts `RILL-R002`. ([#638](https://github.com/rcrsr/rill/pull/638))
- **Breaking: a bracket miss with `??` returns the fallback:** `X[k] ?? d` returns `d` when `X` and `k` both evaluate and the final lookup misses, whether an out-of-range list index or an absent string key. A number or bool key on a dict or stream is a wrong key, not a missing one, so `dict[a: 1][1] ?? 0` and `$d[true] ?? 0` halt `RILL-R009`, as without `??`, and a non-field key in pipe selection halts too. Variable, postfix, parenthesized, literal, and method-call receivers behave alike. ([#638](https://github.com/rcrsr/rill/pull/638), [#639](https://github.com/rcrsr/rill/pull/639))
- **Breaking: a typed destructure element that fails its type halts `#TYPE_MISMATCH`:** `dict[a: "x"] -> destruct<a: $q:number>` now halts `#TYPE_MISMATCH` with `Type assertion failed: expected number, got string`, where it halted `RILL-R001`. A destructure into an already type-locked variable without an annotation keeps `RILL-R001`. ([#638](https://github.com/rcrsr/rill/pull/638))
- **Breaking: mixing positional and keyed destructure elements is a parse error:** `destruct<$a, k: $b>` now fails with `RILL-P026`; a pattern is all positional or all keyed. It previously bound by position. ([#616](https://github.com/rcrsr/rill/issues/616), [#638](https://github.com/rcrsr/rill/pull/638))
- **Breaking: declared types travel with values:** A capture annotation or `:T` assertion sets a declared type that travels with the value through `$`, captures, grouped expressions, `pass`, destructures, closure parameters, and element and field reads on a declared collection, in every access form: `[i]`, `.name`, `.$k`, `.(expr)`, `.(a || b)`, and pipe selection such as `"a" -> $d`. `.^type` reports the declared type, so `42 => $x:union(string, number)` then `$x.^type.name` is `"union"` where it was `"number"`. `.^effective` is new and reports the own type. Computed results, such as operator, method, and call results, take their own type. `any` is not a declaration: `1 => $x:any` locks as `number`, and a later `"a" => $x` halts. A typed parameter carries its declared type, so inside `fn(v: union(string, number)) { ... }` called with `1`, `$v.^type == union(string, number)` and `$v.^effective == number` are both true. `effective` is a reserved annotation key, so `^(effective: ...)` is a parse error. `toNative` is unchanged and reports the own type. `$v -> :?number` also works as a member check under a declared union. `1 => $x:any` used to leave `$x` unlocked and reassignable to another type; it now locks as `number`. A bare kind annotation (`:list`, `:dict`, `:fn`) now makes `.^type` report that kind where it reported the inferred structure; `.^effective` reports the structure. Before: `$v.^type.name` dispatch and `$v.^type == number` read the own type. After: write `$v.^effective.name` and `$v.^effective == number`. ([#561](https://github.com/rcrsr/rill/issues/561), [#593](https://github.com/rcrsr/rill/pull/593), [#596](https://github.com/rcrsr/rill/pull/596))
- **Breaking: `error_code` is a reserved type name:** `fn(error_code: T)` parameter names now raise `RILL-P003`; `$error_code` variables and dict keys are unaffected. `formatStructure` and signature serialization print a union containing every error code as `error_code`. ([#587](https://github.com/rcrsr/rill/issues/587), [#591](https://github.com/rcrsr/rill/pull/591))
- **Breaking: atoms are identified by name, with no `#R001` fallback:** An atom is now its name, so `#WIRED == #R001` is `false` where an unregistered name used to collapse to `#R001`, and `#WIRED -> string` is `"WIRED"`. `"name" -> atom` converts any valid identifier, including `"ok"`, which previously halted. A string that is not a valid atom name halts `#INVALID_INPUT` where it previously yielded `#R001`. Scripts and hosts that compared against `#R001` to detect unknown codes must update. ([#577](https://github.com/rcrsr/rill/issues/577), [#582](https://github.com/rcrsr/rill/issues/582), [#588](https://github.com/rcrsr/rill/pull/588))
- **Breaking: the core error set is closed:** The set of error codes is the built-in atoms except `ok`; `IGNORE` is no longer a built-in atom. `ctx.invalidate` now throws `RILL-R084` for a code outside that set, where it previously produced `#R001`; carry domain detail in the message or provider instead. `ctx.catch` rejects with `RILL-R084` when its detector returns such a code, so the original error is lost; hosts that mapped a custom code there previously got `#R001`. The exported `resolveAtom` now throws an `Error` for an invalid atom name, where it never threw before. In `guard(on: ...)` and `retry(on: ...)`, a name outside the set and an empty `on: list[]` are now parse errors (`RILL-P004`). To catch every catchable halt, write a bare `guard { ... }`. The `RILL-R084` registry entry now covers both cases. ([#577](https://github.com/rcrsr/rill/issues/577), [#583](https://github.com/rcrsr/rill/issues/583), [#588](https://github.com/rcrsr/rill/pull/588))
- **Breaking: argument-validation halts are `#INVALID_INPUT` or `#TYPE_MISMATCH` instead of `RILL-R001`:** `range` with a step of 0, `repeat` with a negative count, and invalid `fan` and `filter` options now halt with these codes. A non-dict options value or a non-number `concurrency` halts `#TYPE_MISMATCH`; a `concurrency` that is not a positive integer, or an unknown option key, halts `#INVALID_INPUT`. A `filter` predicate that returns a non-bool now halts `#TYPE_MISMATCH`. A non-closure body passed to `seq`, `fan`, `acc`, `fold`, or `filter` now halts `#TYPE_MISMATCH` instead of `RILL-R040`. `.repeat`, `.pad_start`, `.pad_end`, and `repeat()` now halt `#INVALID_INPUT` for a negative or non-integer count or length, which were previously floored, clamped, or ignored. `take` over more than 10,000 elements now halts `RILL-R010` instead of truncating to 10,000. `sort` on an iterator now materializes the iterator and sorts its values, where it previously sorted the iterator's internal fields. Hosts or scripts matching the old codes must update. ([#533](https://github.com/rcrsr/rill/issues/533), [#542](https://github.com/rcrsr/rill/pull/542))
- **Breaking: `duration()` and `datetime()` report `#TYPE_MISMATCH`, and duration ordering reports `RILL-R002`:** `duration()` and `datetime()` now halt `#TYPE_MISMATCH` for wrong-typed arguments. The optional `hour`, `minute`, `second`, and `ms` arguments of `datetime()` now halt `#TYPE_MISMATCH` when they are not numbers, where they previously defaulted to 0. A non-string `datetime()` input now halts `#TYPE_MISMATCH` instead of `#INVALID_INPUT`. Ordering durations with different calendar components now halts `RILL-R002`. The registry text for `RILL-R001`, `RILL-R002`, `RILL-R009`, and `RILL-R010` is updated to describe the cases that raise them; the ids are unchanged. Hosts or scripts matching the old codes must update. ([#534](https://github.com/rcrsr/rill/issues/534), [#542](https://github.com/rcrsr/rill/pull/542))
- **Breaking: one index rule for `[]`, `.(n)`, `.at`, and list dispatch:** `.at` now counts a negative index from the end, so `list["a", "b"] -> .at(-1)` returns `"b"`; on a string it counts code points. An out-of-range `.at` index halts with `RILL-R009` instead of `RILL-R002`, so `.at(9) ?? 0` returns the default. A non-integer index at `[]`, `.(n)`, `.at`, `n -> list[...]`, or `n -> $list` halts `#INVALID_INPUT`; list dispatch previously truncated `1.5` to `1`. A `slice<>` step of 0 halts with `#INVALID_INPUT` instead of `RILL-R002`. Piping a non-number into `list[...]` dispatch halts with `RILL-R002` instead of `RILL-R041`, and an out-of-range `list[...]` dispatch halts with `RILL-R009` instead of `RILL-R042`. `RILL-R013`, `RILL-P008`, `RILL-R041`, and `RILL-R042` are no longer raised; their registry entries stay, marked retired, so help URLs keep resolving. The registry text for `RILL-R002` and `RILL-R009` is updated. `[]` on a string still halts with `RILL-R002` ("Cannot index string"). Hosts or scripts matching the old codes must update. ([#534](https://github.com/rcrsr/rill/issues/534), [#549](https://github.com/rcrsr/rill/pull/549))
- **Breaking: datetime, duration, and vector method argument halts carry new error codes:** `.add`, `.subtract`, `.multiply`, and `.diff` on datetimes and durations, and `.similarity`, `.dot`, and `.distance` on vectors, no longer halt `RILL-R003`. A wrong-typed argument halts `#TYPE_MISMATCH`. A negative `.subtract` result, a negative `.multiply` factor, a non-finite or fractional-month `.multiply` result, `.total_ms` on a calendar duration, and a vector dimension mismatch halt `#INVALID_INPUT`. A non-closure argument to `chain()`, or a non-closure element in its list, halts `RILL-R040`. Hosts or scripts matching `RILL-R003` for these cases must update. The registry text for `RILL-R002` and `RILL-R040` is updated to describe the cases that raise them; the ids are unchanged. ([#534](https://github.com/rcrsr/rill/issues/534), [#550](https://github.com/rcrsr/rill/pull/550))
- **Breaking: `CONDITION_TYPE` names the literal type and covers `while`, `do ... while`, and `assert`:** The checker rule now reports `Condition is a string literal; conditions must evaluate to bool.` with the literal's rill type in place of `non-bool`. It also fires on a bare non-boolean literal used as a `while`, `do ... while`, or `assert` condition, which the runtime already rejected with `RILL-R002`. Scripts that were clean before can now show new warnings. Tools matching the old message text must update. ([#538](https://github.com/rcrsr/rill/issues/538), [#556](https://github.com/rcrsr/rill/pull/556))
- **Duration ordering works unless the components disagree in direction:** Ordering two durations with `<`, `>`, `<=`, `>=`, or `sort` now succeeds when one is greater than or equal to the other in both its months and its ms component, so a duration of 2 months and 5 ms orders above one of 1 month and 3 ms. Only a pair where one has more months and the other more ms halts with `RILL-R002`, since the order then depends on the length of a month. Previously any pair with different months halted. ([#550](https://github.com/rcrsr/rill/pull/550))
- **Breaking: `#` starts an atom when a letter or `_` follows, in any case:** `#` followed by a letter or `_` starts an atom, so `#todo` and `#Todo` are atoms. Any other `#` is a comment. Atom names are case-sensitive. `#ok` is writable, and `$v.!code == #ok` is true on a valid value. `1 #note` and `#TODO fix this later` are now parse errors (`RILL-P024`), and a lone `#todo` statement is a discarded atom that the checker warns about. Add a space after `#` in every comment. `@rcrsr/rill` now exports `ERROR_CODES`, the core error set. ([#584](https://github.com/rcrsr/rill/issues/584), [#589](https://github.com/rcrsr/rill/pull/589))
- **Breaking: dict keys are strings:** A dict key is always a string. Before: `dict[1: "a"]` stored a number key, `$d[1]` read it, and `$d[1]` on a string-keyed dict halted `RILL-R009`. After: a number or bool key written in a literal is stored as the string of its spelling, so `dict[1: "a"]` has the key `"1"`, and a number, bool, or other non-string selector on a dict halts `#TYPE_MISMATCH` before `??` can recover it. Convert first: `$d[$n -> string]`. An element of a multi-key list must be a string: `dict[[0.50, 2]: "a"]` halts `RILL-R002` with `Multi-key dict entry keys must be string, got number; quote the key`, since `0.50` evaluates to `0.5` and loses its spelling. Write `dict[["0.50", "2"]: "a"]`. The rule covers dict literals, ordered literals, and dispatch tables. A single `dict[1: x]` or `dict[true: x]` key still stores its spelling. Writing the same identifier, string, number, or bool key twice in one dict or ordered literal halts at parse time with `RILL-P027`. Dict literals had no duplicate check and kept the last value, so `dict[a: 1, a: 2]` was `dict[a: 2]`; dispatch tables had none and the first match won; ordered literals raised `RILL-P004`. Dict iteration, `.keys`, `.values`, and `.entries` visit keys in UTF-16 order, where string keys came first, then number keys, then bools. The default `sort` key on a dict is the string key, so number-spelled keys sort `"1", "10", "2"` where they sorted numerically. `getTypedKeyEntries` is no longer exported, `toNative` no longer emits a `__rill_typed_keys` field, and `__rill_typed_keys` is an ordinary key, no longer a reserved brand key. ([#648](https://github.com/rcrsr/rill/pull/648)) The checker rule `DICT_KEY_SPELLING` flags the number and bool spellings, and `DISPATCH_SELECTOR_NOT_STRING` flags a non-string selector.
- **Breaking: `.entries` returns tuples:** `.entries` on a dict or ordered returns a list of two-element tuples `tuple[key, value]`. Before: `dict[a: 1].entries` was `list[list["a", 1]]`. After: `list[tuple["a", 1]]`. Index the pair with `[0]` and `[1]`. ([#648](https://github.com/rcrsr/rill/pull/648)) The checker rule `ENTRIES_PAIR_AS_LIST` flags a pair used as a list.
- **Breaking: every key form selects as `[expr]` does, and a probe agrees with its read:** `$c.$k` validates its key exactly as `$c[$k]` does, and `.?[expr]` and `.?$k` validate theirs the same way, on every receiver. A key the receiver rejects halts with the bracket read's error, `#TYPE_MISMATCH` on a dict or stream and `RILL-R002` on a list, tuple, or ordered value, and `??` does not recover it, because the key is wrong rather than absent. Only a genuine miss, an absent key or an out-of-range index, yields `false` from a probe and the fallback from `??`. `list[1, 2].?[5]` is `false`, while `list[1, 2].?["a"]`, `tuple[1].?[true]`, `ordered[a: 1].?[list[1]]`, and `"s".?["len"]` halt. A string held in `$k` is a key, not a field name, so `$list.$k` with `$k` holding `"a"` halts `List index must be number, got string` where it halted `RILL-R003`, and `$str.$k ?? "d"` no longer falls back. A string or number key on a type value, atom, closure, iterator, or vector halts `Cannot index <type>` in every form. This removes the dynamic read of a type property: `string => $t` then `$t.$k` with `$k` holding `"name"` returned `"string"` and now halts `RILL-R002`; read the property by name, `$t.name`. `$d.$k` reports a missing key as `$d[$k]` does, `Undefined dict key: k`, where it said `Dict has no field 'k'`; `??` recovers it as before. Every form that selects by key reports a miss as `$d[k]` does: `k -> $d`, a dispatch table `k -> dict[...]`, hierarchical dispatch `list["a", "k"] -> $d`, and `destruct<k: $x>` say `Undefined dict key: k` where they said `Dict dispatch: key 'k' not found` or `Key 'k' not found in dict`, and an absent ordered key says `Undefined ordered key: k`. The error id stays `RILL-R009`, and `??` recovers each miss as before. A hierarchical step selects as `[k]` does on its receiver, so `list["a", 0] -> dict[a: ordered[x: 5]]` and a tuple step now select by position where they halted `Hierarchical dispatch type mismatch`. Spelled field names such as `$v.name`, `$v.?name`, and `$t.inner` are unchanged, and a missing `$d.name` still says `Dict has no field 'name'`. A stream takes only a string key, so `$s[1]`, `$s.$k`, and `$s.?[1]` halt `#TYPE_MISMATCH` with `Dict key must be string, got number`, as a dict does, where `$s[1]` halted `RILL-R009`. A stream step in hierarchical dispatch selects as `$s[k]` does, so with `dict[s: $s] => $d`, `list["s", "done"] -> $d` reads the stream's `done` where it halted `Hierarchical dispatch type mismatch`; that halt and its `currentType`, `keyType`, and `key` payload are gone. Every key-miss halt carries `{ key }` in its payload, in every form that reports `Undefined dict key`, `Undefined ordered key`, or `Dict has no field`, and a `destruct<>` miss adds `availableKeys`. A non-string variable or computed dict-literal key names its rill type, so `dict[$k: 1]` with `$k` holding a list says `got list` where it said `got object`. A bad list key now reads `List index must be number, got <type>` in the bracket read, a pipe into a list variable, and hierarchical dispatch, where the last two read `List dispatch requires number index` and `Hierarchical dispatch type mismatch`. A dispatch table validates every key list in every entry before matching, so `"a" -> dict[a: 1, list[1]: "x"]` and `1 -> dict[list[1, 2]: "x"]` halt `RILL-R002` with the multi-key message, and an empty key list halts as it does in a dict literal. ([#648](https://github.com/rcrsr/rill/pull/648))
- **Breaking: AST types changed for string dict keys and `.?[expr]`:** `ExistenceCheck.finalAccess` changed from `FieldAccess | null` to `PropertyAccess`: it can now be a `BracketAccess` for `.?[expr]`, and it is no longer nullable because bare `.?` is removed. Consumers must handle `BracketAccess` (discriminated by `accessKind: 'bracket'`) alongside the `FieldAccess` variants (discriminated by `kind`). `DictEntryNode.key` no longer includes `number | boolean`, and `DictEntryNode.keyForm` gains `'number'` and `'bool'`. ([#648](https://github.com/rcrsr/rill/pull/648))
- **Breaking: a code block is never a value:** A head, statement, or parenthesized block runs where it is written, with the enclosing `$`. `{ 5 } => $x` now binds `5`, not a function, and a block that reads `$` where none is bound halts `RILL-R005`. Store a function with `fn`: `{ $ + 1 } => $inc` becomes `fn { $ + 1 } => $inc`. `{ body }:T` and `{ body }:?T` assert or check the block's result, at every position a block runs, including a conditional branch, where `true ? { 5 }:number ! { 6 }` halted `RILL-P001` before. ([#659](https://github.com/rcrsr/rill/pull/659))
- **Breaking: collection entries hold blocks and run them on selection:** A `{ ... }` entry in a `dict[...]`, `list[...]`, `tuple[...]` or `ordered[...]` is held, not converted to a function. Dispatch (`"a" -> dict[a: { "got {$}" }]`, `0 -> list[{ 5 }]`) runs it with `$` bound to the selector. Access (`$d.a`, `$d.$k`, `$d[sel]`) runs it with the enclosing `$`. It runs again on every selection. `$c.name(args)` selects, then calls the result. An intermediate dispatch path step that selects a held block runs it with the step key as `$`. `$@` inside a held block is lexical. An annotation on an argument or entry attaches to the function or held block; on a head block it is ignored. `.^type` of a held entry is `fn()`. ([#659](https://github.com/rcrsr/rill/pull/659))
- **Breaking: pipe-target access binds the piped value:** `5 -> $d.a` runs a held block selected by the target with `5` as `$`. ([#659](https://github.com/rcrsr/rill/pull/659))
- **Breaking: non-selecting reads halt on held entries:** Iteration, `.values`, `.entries`, `.first`, spread, equality and string interpolation over a collection holding a block halt instead of running or comparing it. Only a selecting read runs a held block. ([#659](https://github.com/rcrsr/rill/pull/659))
- **Breaking: `fn` entries are returned uncalled:** Selecting an entry that holds a `fn` value, including one loaded through `use<>`, returns the function without calling it. Call it explicitly: `$d.f()`. Before, selection called a zero-parameter function. ([#659](https://github.com/rcrsr/rill/pull/659))
- **Breaking: the no-parens method form returns a stored `fn` uncalled:** `$d -> .f` and `dict[f: fn { 5 }].f` return the function, as `$d.f` does, instead of calling it. Write `$d.f()` to call it. Host property callables are unchanged. ([#659](https://github.com/rcrsr/rill/pull/659))
- **Breaking: argument blocks are typed by their reads:** A block passed as an argument takes its parameter shape from how it reads `$` and `$@`, so `{ $ * 2 }` is a one-parameter function and `{ 5 }` takes none. ([#659](https://github.com/rcrsr/rill/pull/659))
- **Breaking: exact operator arity:** `seq`, `fan`, `filter` and `sort` require a block whose arity matches. `seq({ 5 })` halts `RILL-R045`, and `seq({ $@ })` halts `RILL-R044`. `fold` and `acc` with a function of fewer than two parameters, such as `fold(0, fn(x) { $x })`, halt `RILL-R045`; a third required parameter halts `RILL-R044`. ([#659](https://github.com/rcrsr/rill/pull/659))
- **Breaking: `iterate` parameter renamed:** The `closure` parameter of `iterate` is now `body`. Call sites passing `closure:` by name must use `body:`. ([#659](https://github.com/rcrsr/rill/pull/659))
- **Breaking: `seq`, `acc` and `fold` no longer rebind scope:** The body no longer sees the element and `@` variables through a per-call scope. `@` is not set as a scope variable, the accumulator arrives only as the second argument, and the body keeps its own defining scope. ([#659](https://github.com/rcrsr/rill/pull/659))
- **Breaking: pipe-target block runs no longer count call depth:** Running a block as a pipe target does not add to the call-depth limit. ([#659](https://github.com/rcrsr/rill/pull/659))
- **Breaking: `RILL-P031` on asserted block targets:** A block pipe target wrapped in a type assertion, type check, or annotation that does not read `$` halts `RILL-P031` with `Block pipe target does not read the piped value`, as a bare block already did. A wrapped block that reads `$` is unchanged: `5 -> { $ }:number` still runs. ([#659](https://github.com/rcrsr/rill/pull/659))
- **Breaking: tuple and ordered entries pass the invalid-value gate:** An invalid value written as a `tuple[...]` or `ordered[...]` entry halts at construction, as it already did in a dict or list entry. ([#659](https://github.com/rcrsr/rill/pull/659))
- **Breaking: every read that would expose a held block now runs or halts:** `.at(i)` and a `destruct<>` position select one entry, so they run a held block with the enclosing `$`, as `[i]` does. `slice<>`, `.head`, `.tail`, `.reverse`, `.join`, `.has`, `.has_any`, `.has_all`, `take`, `skip`, `chain`, conversion (`-> list(any)`, `-> ordered`, `-> string`) and `log` halt `#TYPE_MISMATCH` naming the entry, as iteration and `.values` do. Before, they returned the block as a value. ([#659](https://github.com/rcrsr/rill/pull/659))
- **Pipe-variable access runs a held block:** `list[{ $.len }] -> $[0]` and `dict[a: { $.len }] -> $.a` run the selected block with the piped value as `$`. Before, they returned the block uncalled. ([#659](https://github.com/rcrsr/rill/pull/659))
- **A check on an argument block returns `bool`:** `seq({ $ }:?number)` passes a function of type `fn(any):bool`, so `list[1, "a"] -> seq({ $ }:?number)` gives `list[true, false]`. Before, the block ran in place and halted on an unbound `$`. ([#659](https://github.com/rcrsr/rill/pull/659))
- **Host conversion of a held block:** `toNative` reports a held entry as the signature `fn():any` and does not run it, matching `.^type`. ([#659](https://github.com/rcrsr/rill/pull/659))
- **Breaking: `enumerate` halts on held blocks:** `enumerate` on a list or dict that holds a code block halts `#TYPE_MISMATCH` naming the entry, as `seq` and `.values` do. ([#659](https://github.com/rcrsr/rill/pull/659))
- **Breaking: host functions reject held blocks:** Passing a collection that holds a code block to a host function halts `#TYPE_MISMATCH` naming the entry. A value returned to the host still reports the entry as `fn():any`. ([#659](https://github.com/rcrsr/rill/pull/659))
- **Breaking: exact arity for `start_when`, `stop_when`, `iterate` and `chain`:** Each calls its function with one argument. `start_when({ true })` halts `RILL-R045` and `iterate({ $@ })` halts `RILL-R044`. Write `start_when({ $ > 1 })`. ([#659](https://github.com/rcrsr/rill/pull/659))
- **Breaking: message wording says "function":** Runtime, parser and checker messages that said "closure" now say "function". ([#659](https://github.com/rcrsr/rill/pull/659))
- **Breaking: a type followed by a value on the same line is one literal:** `union(string, number) 42` and `list(number)[1, 2]` are a single declared literal, where each was a type expression and a separate statement. A newline between them keeps two statements, so `list(number)` on one line and `[1, 2]` on the next are still two. `(list(number))[1]` and `$t[1]` still parse as an index on a type value, which halts `RILL-R002`. ([#628](https://github.com/rcrsr/rill/issues/628))
- **Breaking: `list(number) #note` halts:** The atom `#note` is now the value of a declared literal, so the line halts `#TYPE_MISMATCH` with a hint that a comment needs a space after `#`. Write `list(number)  # note`. ([#628](https://github.com/rcrsr/rill/issues/628))
- **A spaced collection keyword is legal, and `RILL-P007` narrows:** `list [1, 2]`, `dict [a: 1]`, `tuple [1]`, and `ordered [a: 1]` parse as the same literal as the adjacent form, so `list [1, 2] == list[1, 2]` is `true`. `RILL-P007` now covers only `use <`, `destruct <`, and `slice <` with a gap before the opener, and a second spread. A newline or comment between keyword and `[` still stops the fold. The checker reports the spaced form with `SPACING_DECLARATION`. ([#628](https://github.com/rcrsr/rill/issues/628))
- **Breaking: `expr:list [i]` fails to parse:** The spaced `list [` opens a collection literal, so it no longer indexes after a written type. Index a parenthesized type instead, as in `(expr:list)[i]`. ([#628](https://github.com/rcrsr/rill/issues/628))
- **Breaking: `-> list(T)[i]` and `-> string[i]` are declared targets:** The piped value is no longer converted and then indexed. The bracket is a literal checked against the type and dispatched as a target. ([#628](https://github.com/rcrsr/rill/issues/628))
- **Breaking: a declared dispatch table evaluates every entry:** A declared dict literal used as a dispatch table evaluates every entry before selecting one, so the declared type can check each entry. ([#628](https://github.com/rcrsr/rill/issues/628))
- **Checker `typeAfterStep` treats `:any` as pass-through:** A `:any` step keeps the static type of the previous step instead of replacing it, so rules reading the receiver type see the underlying type. ([#592](https://github.com/rcrsr/rill/issues/592))
- **Reduced the overhead of declared types when no value carries one:** The evaluator takes fast paths while no value carries a declared type, and `pnpm --filter @rcrsr/rill bench` (`packages/core/scripts/bench-eval.ts`) measures the cost. The ratios are measured against the evaluator before the declared-type tracking added in [#593](https://github.com/rcrsr/rill/issues/593), and are not a gain over the previous commit: `fold` 1.15-1.29x, method calls 1.17-1.24x (from 1.89x), function calls 1.16-1.18x (from 1.42x), and variable reads 0.93-1.04x, against a budget of 1.30x or less. ([#594](https://github.com/rcrsr/rill/issues/594), [#662](https://github.com/rcrsr/rill/pull/662))
- **Breaking: a function stored in a dict no longer sees the dict as `$`:** Before, `dict[f: fn { $.n }, n: 3] => $d` then `$d.f()` read `$` as the dict and gave `3`. Now `$d.f()` halts `RILL-R044` for the missing argument. Remedy: take the dict as a parameter, `fn(d: dict) { $d.n } => $f` then `dict[f: $f, n: 3] => $d`, and call `$d.f($d)`, which gives `3`. A host property callable, `callable(fn, true)`, runs under every selecting form with the collection as `args.self`, including a nested dict, a dict returned by a host function, and a literal dict dispatch such as `"p" -> dict[a: 1, p: $p]`, which returned the callable uncalled before. An ordered value takes every call and method form a dict does. `$o.p()`, `$o -> .p()`, `$o -> .p`, `ordered[...].p()`, and `v -> $o.p()` run a property callable with the ordered as `args.self`. `$o.f(2)` and `2 -> $o.f()` call a stored `fn`. `$o -> .a` and `ordered[a: 1].a` read a plain entry. Each of these halted `RILL-R007` or `RILL-R002` before. A name the ordered lacks halts `RILL-R009` `Undefined ordered key: z` in these forms, as `$o.z` does. Pipe selection from a list or tuple, `0 -> $l`, returns a held property callable as stored, matching `$l[0]`, where it halted `RILL-R044`. A dict literal and a host-variable dict no longer copy their callables. `boundDict` is removed from the published callable types, and a script callable reports `isProperty` as `false`. ([#627](https://github.com/rcrsr/rill/issues/627), [#662](https://github.com/rcrsr/rill/pull/662))
- **Breaking: a named-parameter function may not read a bare `$`:** A function literal with named parameters whose body reads `$` or `$@`, as in `fn(x) { $ }` or `fn(x) { $x + $ }`, halts parsing with `RILL-P029`. Remedy: read the named parameter, `fn(x) { $x }`, or use unnamed parameters, `fn { $ }`. A bare `yield`, `return`, `pass`, or `while` in the body counts as a `$` read. ([#627](https://github.com/rcrsr/rill/issues/627), [#662](https://github.com/rcrsr/rill/pull/662))
- **Breaking: `.params` on a function removed:** Reading `.params` in any form, `$f.params`, `($f).params`, and `$f -> .params`, halts `RILL-R008` and names `.^type.annotations` and `.^type.inner`. Before, `($f).params` and `$f -> .params` halted `RILL-R003`. After: `$f.^type.inner` for the parameters and `$f.^type.annotations` for their annotations. `.params` on a value that is not a function now follows the general field read, so `dict[params: 7].params` is `7`. ([#627](https://github.com/rcrsr/rill/issues/627), [#662](https://github.com/rcrsr/rill/pull/662))

### Removed

- **Breaking: bare `.?` is removed:** `.?` with no field, key, or annotation after it, as in `$r.?`, `$x -> .?`, `($.?)`, and `$x.? ?? fallback`, is now parse error RILL-P006 in every position that accepts an existence check. Test validity with `.!`. ([#769](https://github.com/rcrsr/rill/pull/769))
- **Breaking: `ATOM_UNREGISTERED` removed:** The rule is replaced by `ATOM_CASE_MISMATCH`, `ATOM_NOT_ERROR_CODE`, `ATOM_DISCARDED`, and `ON_LIST_SINGLE`. A config that names `ATOM_UNREGISTERED` now fails `validateConfig` with `UNKNOWN_RULE_CODE`. ([#585](https://github.com/rcrsr/rill/issues/585), [#589](https://github.com/rcrsr/rill/pull/589))
- **Breaking: `registerErrorCode` and atom `kind` removed:** `registerErrorCode` is no longer exported, and `ExtensionFactoryCtx` is now `{ signal }`. The atom shape that `toNative` returns loses its `kind` field. A host function that returns an atom carrying any key beyond `__rill_atom` and `name`, such as a hand-built `kind`, now halts with `RILL-R085`. Downstream repositories must delete their `registerErrorCode` calls and report domain failures with a core code plus detail in the message. ([#577](https://github.com/rcrsr/rill/issues/577), [#582](https://github.com/rcrsr/rill/issues/582), [#588](https://github.com/rcrsr/rill/pull/588))
- **Breaking: namespaced `ns::fn()` host calls removed:** Any `ns::fn(...)` call or `-> ns::fn` pipe target now halts at parse time with `RILL-P012` ("Syntax removed"), with a hint to use `use<ext:ns> => $ns` then `$ns.fn()`. Before: `math::add(1, 2)`. After: `use<ext:math> => $math` then `$math.add(1, 2)`. Nested namespaces become nested members, so `io::file::read` is `$io.file.read`. Host function keys containing `::` can't be reached from scripts; group them into an extension dict and serve it through `extResolver`. The `HostRefNode` type and the `'HostRef'` `NodeType` member are removed from the public API. The `::` token in slice shorthand such as `slice<::2>` is unchanged. Downstream repositories (rill-ext, rill-agent, rill-cli) may need updates. ([#537](https://github.com/rcrsr/rill/issues/537), [#540](https://github.com/rcrsr/rill/issues/540), [#541](https://github.com/rcrsr/rill/pull/541))
- **Breaking (type level): `TOKEN_TYPES.UNDERSCORE` removed:** The `UNDERSCORE` entry of `TOKEN_TYPES` and its `TokenType` member are gone. The lexer never produced it and scripts are unaffected; code that references it must drop the reference. ([#544](https://github.com/rcrsr/rill/pull/544))
- **Breaking: the `|` type separator is removed; unions are written `union(...)`:** `A|B` in a type position now fails at parse time with `RILL-P011`, and the message names the rewrite, such as `The '|' type separator was removed; write union(string, number)`. No release accepts both spellings. Before: `$x:number|string`. After: `$x:union(number, string)`. Before: `-> :string|number`. After: `-> :union(string, number)`. Before: `list(number|string)`. After: `list(union(number, string))`. Before: `fn(a: string|number)` in a host `signature` string. After: `fn(a: union(string, number))`. Function literal syntax is otherwise unchanged by this change. Hosts see three changes: `union` is a reserved type name, manifest parameters of a union type print `union(...)` where they previously printed `any`, and `TypeStructure` gains a `literal` variant that appears only inside a union's `members`. ([#558](https://github.com/rcrsr/rill/issues/558), [#590](https://github.com/rcrsr/rill/pull/590))
- **Breaking: `.^input`, `.^output`, and `.^chunk` removed:** `.^input` and `.^output` on a function halt `RILL-R008`, and `.^chunk` and `.^output` on a stream halt `RILL-R003`; each message names the replacement. Read the same information from the type value instead. Before: `$f.^input`. After: `$f.^type.inner`. Before: `$f.^output`. After: `$f.^type.outer`. Before: `$s.^chunk`. After: `$s.^type.inner`. Before: `$s.^output`. After: `$s.^type.outer`. `input`, `output`, and `chunk` are now ordinary annotation keys, so `^(input: "csv") fn(x) { $x } => $f` makes `$f.^input` return `"csv"`. `$f.^input ?? "x"` returns `"x"` with no hint, but `??` does not recover a stream probe, and `guard` catches neither halt. Search scripts for these probes rather than relying on the halt. ([#565](https://github.com/rcrsr/rill/issues/565), [#596](https://github.com/rcrsr/rill/pull/596))
- **Breaking: `.(expr)`, `.?(expr)`, `.(a || b)`, and `.{...}` removed:** These forms now halt at parse time with `RILL-P012` ("Syntax removed"), and the message names `$c[expr]` and `$c.?[expr]`. The same holds after a pipe: `$d -> .("a")` and `$d -> .{...}` halt `RILL-P012` where they halted `RILL-P001`. Before: `$d.($k)`, `$d.?($k)`, `$d.(a || b)`. After: `$d[$k]`, `$d.?[$k]`, and `$d.a ?? $d.b`. The AST exports `FieldAccessComputed`, `FieldAccessBlock`, and `FieldAccessAlternatives` are removed, and `DictEntryNode.key` narrows to `string | ListLiteralNode | DictKeyVariable | DictKeyComputed`, with `keyForm` gaining `'number'` and `'bool'`. ([#648](https://github.com/rcrsr/rill/pull/648))

### Fixed

- **A nested conversion failure names where it happened:** `list["not atom"] -> list(atom)`, a malformed duration, and a number that reads as infinity now name the failing part, as in `(element 0)`. A part inside a nested list names its full path, as in `(field 'a', element 0)`. The error code is the one the bare conversion raises, unchanged. ([#769](https://github.com/rcrsr/rill/pull/769))
- **No false `THROWAWAY_CAPTURE` beside a parse error:** A capture that a statement which failed to parse reads, such as `$x` in a bare `$x.?`, is no longer reported as unused. ([#769](https://github.com/rcrsr/rill/pull/769))
- **Faster type-mismatch reports on shared and invalid values:** A comparison that finds no type overlap between large values sharing sub-values, and `.has_any` or `.has_all` with many invalid candidates, now halt in much less time. ([#769](https://github.com/rcrsr/rill/pull/769))
- **A string past the maximum length halts with a code:** Interpolation, `-> string`, `log`, `.join`, `.replace`, `.replace_all`, `.upper`, `.lower`, and the padding of `.pad_start` and `.pad_end` raised a raw "Invalid string length" error that `guard` could not catch. Every string builder now halts `#INVALID_INPUT`, which `guard` catches. ([#705](https://github.com/rcrsr/rill/issues/705)) ([#769](https://github.com/rcrsr/rill/pull/769))
- **`skip(n)` on a stream:** The chunk kind seen while skipping now applies to the rest of the stream, so chunks `1, 'a', 'b'` through `skip(1)` halt `#TYPE_MISMATCH`, and the stream is released when reading the rest halts. ([#769](https://github.com/rcrsr/rill/pull/769))
- **`.first()` on a stream with an invalid `.next`:** It now raises the halt `.next` holds instead of `RILL-R002`. ([#769](https://github.com/rcrsr/rill/pull/769))
- **Printing a dict with a `toString` key no longer throws a JavaScript `TypeError`:** `"{$d}"`, `error "x {$d}"`, `log($d)`, `$d -> string`, and `.join` over such a dict now print the dict. ([#769](https://github.com/rcrsr/rill/pull/769))
- **Names inherited from JavaScript objects are ordinary unknown names:** `$d.valueOf`, `$d.toString`, `$d.constructor`, `$d.hasOwnProperty`, and `$d.__proto__` on a dict or ordered without that key halted `RILL-R003 Method ... not supported`, which `??` could not recover. They now halt `RILL-R009` like any missing key, and `??` recovers them. The same names on other values now report what any unknown name does, and `.!constructor` and similar read as `""` instead of returning an internal JavaScript value. `buildFieldDescriptor` now halts for such a name when the shape has no such field. ([#769](https://github.com/rcrsr/rill/pull/769))
- **Error-code docs match the runtime:** The docs no longer name the nonexistent `RILL-R004`: a return type mismatch halts `#TYPE_MISMATCH`, and `json` on an unsupported kind halts `#INVALID_INPUT`. The extension guide now reports expected failures with `ctx.invalidate`, where its `new RuntimeError` examples threw a `TypeError`. Its SDK error example now branches on the numeric `status` and keeps vendor error text out of log events and rethrown errors. The error reference no longer calls `RILL-R067` retired, because `serializeValue` still throws it to host code. ([#762](https://github.com/rcrsr/rill/pull/762))
- **Host policy covers functions from iterators and callbacks:** Under a policy that denies a method, a script could still run a function that a policed extension method yielded from an iterator or passed to a script function. Both calls now halt `RILL-R088`. Under a `"*"` deny, allow such a function by its new key, `"iter().value"` for an iterator element or `"each(callback)[0]"` for a callback argument. ([#714](https://github.com/rcrsr/rill/pull/714))
- **`NAMING_SNAKE_CASE` no longer slows the checker on large scripts:** Building the rename fix rescanned every capture and reference in the script once per violation, so the rule cost grew with violations times script size. On a 2,000-line script with 200 violations it took 23% of `runRules`. The language service now indexes captures and references by name once per run. Diagnostics and fixes are unchanged. ([#680](https://github.com/rcrsr/rill/pull/680))
- **`generateManifest` prints parameter defaults:** A parameter with a default now prints `= literal` after its type, as in `fn(name: string = "world"):any`, so a manifest entry registered again keeps the default. It dropped every parameter default before. A default with no rill literal form (datetime, duration, function, vector, iterator, stream, type value, non-finite or exponent-form number, or a collection holding one) is left out, wherever it sits, including a dict field default and a return type. Such a field default printed as text that could not be registered before. That parameter or field is required when the entry is registered again, and every other default in the entry still prints. The same rule now governs every display of a default: `.signature`, `getFunctions`, hover, and error messages leave out a default with no literal form, where they printed its display text before, and print list, dict, tuple, ordered, and map literal defaults on a script `fn` type, which they left out before. ([#597](https://github.com/rcrsr/rill/issues/597), [#666](https://github.com/rcrsr/rill/pull/666))
- **Variable-scope and `$ENV`/`$ARGS` docs:** `topic-variables.md`, `topic-design-principles.md`, `ref-language.md`, `ref-grammar.ebnf`, `topic-architecture.md`, and `guide-examples.md` no longer say a loop body creates a local copy of an outer variable. Capturing into an outer variable from a loop body halts `RILL-R001`, and the docs now show it in a runnable example. They also state that rill binds neither `$ENV` nor `$ARGS`: a host binds them, and reading an unbound one halts `RILL-R005`. They also drop the removed `@` loop and `?(cond)` conditional forms from `topic-architecture.md`, `guide-examples.md`, `ref-grammar.ebnf`, and the `RILL-P002` example in `ref-errors.md`, and correct `topic-design-principles.md` and the cheatsheet example. ([#610](https://github.com/rcrsr/rill/issues/610), [#666](https://github.com/rcrsr/rill/pull/666))
- **`seq` and `acc` discard the break value in the docs:** `topic-control-flow.md`, `guide-conventions.md`, and `topic-iterators.md` said a value piped to `break` is returned from `seq`. A `while` or `do` loop yields it; `seq` and `acc` yield the results before the breaking element and discard it. The Find First Match example now uses `filter` and `.head`, the iterator examples no longer break inside `fold` or `seq`, and the `# Returns` comments in `topic-control-flow.md` and the result comments in `topic-iterators.md` are `# Result:` annotations the example harness checks. Docs pages only; runtime behavior is unchanged. ([#611](https://github.com/rcrsr/rill/issues/611), [#666](https://github.com/rcrsr/rill/pull/666))
- **Pipe and capture docs state one rule:** `docs/topic-operators.md` holds the table of what `->` does by target kind and what `=>` does. The cheatsheet, anti-patterns, language reference, and getting-started guide restate it. ([#570](https://github.com/rcrsr/rill/issues/570), [#662](https://github.com/rcrsr/rill/pull/662))
- **A type held in a variable converts as the type does:** `dict(a: string, b: number = 5) => $T` then `dict[a: "x", c: 1] -> $T` fills `b` and drops `c`, giving `dict[a: "x", b: 5]`, as `dict[a: "x", c: 1] -> dict(a: string, b: number = 5)` does. `dict[a: 1] -> $T` with `$T` holding `dict(a: string)` halts `#TYPE_MISMATCH` with `Type assertion failed: expected string, got number`, matching the inline form. ([#602](https://github.com/rcrsr/rill/issues/602), [#641](https://github.com/rcrsr/rill/pull/641))
- **Stacked annotation blocks merge:** `^(first: 1) ^(second: 2) fn(x) { $x } => $fn` now carries both annotations. The outer block was previously discarded. ([#620](https://github.com/rcrsr/rill/issues/620), [#638](https://github.com/rcrsr/rill/pull/638))
- **`??` recovers a missing bracket key or index:** `$list[5] ?? "default"` and `$dict["k"] ?? "default"` return the default; parentheses are no longer needed. ([#601](https://github.com/rcrsr/rill/issues/601), [#638](https://github.com/rcrsr/rill/pull/638))
- **Field access on type values:** `.?` on a type value now reports `true` for `name` and `signature`, so `string => $t` then `$t.?name` is `true`. `??` now recovers a missing property, so `$t.missing ?? "none"` is `"none"` where it halted `RILL-R003`. Every access form agrees on what a field read returns: `.inner`, `.("inner")`, `.$k`, `.(a || b)`, `-> .inner`, and `.?`. Dynamic keys and `.?` reach data fields, type properties, list and tuple positions, and ordered entries. A tuple read through `.$k` with a number key, such as `tuple[1, 2]` with `$k` set to `1`, now returns `2` where it halted `RILL-R003`. `.len`, `.keys`, and `.params` stay readable by written name only, so `list(string).?len` is `false` and `string.("len")` halts `RILL-R003`. `.$k`, `.(expr)`, and `.?(i)` select list, tuple, and ordered positions, `.(a || b)` works on ordered values, and `$o.?(0)` on an ordered value is `true`. A tuple position out of range halts `RILL-R009` `Tuple index out of bounds` where it halted `RILL-R002` `Cannot index tuple`. A non-integer position halts `#INVALID_INPUT` in every form, including `.?` and `??`, so `$t.(1.5) ?? 5` and `$o.?(1.5)` halt. Alternatives over a type value with no match halt `RILL-R003` where they halted `RILL-R002`. Halt trace frames name the function that raised the halt, such as `evaluateVariableAsync` or `selectElement`, instead of removed internal helpers. Superseded in part by [#648](https://github.com/rcrsr/rill/pull/648): the `.(expr)`, `.?(expr)`, and `.(a || b)` forms are removed, and a dynamic key on a type value halts `Cannot index type`, so only a spelled name such as `$t.inner` reads a type property. ([#565](https://github.com/rcrsr/rill/issues/565), [#596](https://github.com/rcrsr/rill/pull/596))
- **Runtime-built mixed lists keep their type:** A list built at run time from mixed values, such as `union(1, "a").inner`, a dict's `.values`, or `seq` results, now reports `list(union(number, string))` and passes through captures, pipes, and `.reverse`, where each halted `RILL-R002`. A mixed list literal such as `list[1, "a"]` has the same type. ([#596](https://github.com/rcrsr/rill/pull/596))
- **Union defaults no longer depend on member order:** When a value matches more than one member of a union parameter or field type, the narrowest matching member fills its defaults; members that are not narrower than one another fall back to canonical order. The first matching member in written order used to fill them, so `fn(d: union(dict(a: number), dict(a: number, b: number = 9)))` and the same union written in reverse filled different defaults for `dict[a: 1]`. Hosts that ordered union members most-specific-first see no change. `union(dict(a: string, b: string = "x"), dict)` now keeps both members instead of reducing to `dict`. ([#596](https://github.com/rcrsr/rill/pull/596))
- **Stream type with a resolution type in an expression:** `stream(number):string` written as an expression now produces the stream type. The `:string` was read as a type assertion on `stream(number)`, so the expression halted with `#TYPE_MISMATCH`. Only a type name directly after the colon is the resolution type. ([#565](https://github.com/rcrsr/rill/issues/565), [#596](https://github.com/rcrsr/rill/pull/596))
- **Postfix type operand runs once:** A postfix assertion or check evaluated its operand twice, so `$f():number` and `$f():?number` each called `$f` two times and repeated any side effect. Both forms now evaluate the operand once. ([#561](https://github.com/rcrsr/rill/issues/561), [#593](https://github.com/rcrsr/rill/pull/593))
- **Status probe docs match the runtime:** `.!` returns a bool and `.!code` returns the code in the language reference, operators, and control-flow pages. ([#586](https://github.com/rcrsr/rill/issues/586), [#591](https://github.com/rcrsr/rill/pull/591))
- **`cycle` docs match the runtime:** `docs/topic-collection-slicing.md` now states that `seq` pulls from `cycle` lazily, so a `break` in the body bounds it. It previously claimed only `take(n)` could. A new language spec file covers `start_when`, `cycle`, and `skip` edge cases. ([#538](https://github.com/rcrsr/rill/issues/538), [#556](https://github.com/rcrsr/rill/pull/556))
- **Checker scope for conditional branches, `timeout()`, `guard`, and `retry()` bodies:** `AVOID_REASSIGNMENT` and `LOOP_OUTER_CAPTURE` now treat a conditional's `{ }` branch and a `timeout()`, `guard`, or `retry()` body as their own scope, as they already did for a `pass` body. Reusing a body-local name after the block or in a sibling body is no longer flagged; reassigning an outer variable inside the body still is. Brace-less branches and grouped expressions are unchanged. ([#546](https://github.com/rcrsr/rill/issues/546), [#549](https://github.com/rcrsr/rill/pull/549))
- **LLM fragments and host API docs match the runtime:** `docs/llm/stdlib.txt` and `docs/llm/types.txt` now state that `.keys`, `.values`, and `.entries` halt with `RILL-R003` on non-dict receivers, and `docs/llm/anti-patterns.txt` no longer shows a string `+` that halts. `docs/ref-host-api.md` documents `ctx.dispose()` instead of a top-level `dispose` export that does not exist, and gains a `BUILTIN_METHODS` section. A new test parses every `Right:` snippet in `docs/llm/*.txt`. ([#537](https://github.com/rcrsr/rill/issues/537), [#541](https://github.com/rcrsr/rill/pull/541))
- **`guard{ body }` parses:** `guard{ body }` with no space before the brace now parses. ([#543](https://github.com/rcrsr/rill/issues/543), [#544](https://github.com/rcrsr/rill/pull/544), [#547](https://github.com/rcrsr/rill/pull/547))
- **Language service scope after `pass`:** The language service no longer reports captures made inside a `pass` body as visible after it. The checker now treats a `pass` body as its own scope, so `AVOID_REASSIGNMENT` no longer flags reusing a pass-local name after the pass or in a sibling pass, and still flags reassigning an outer variable inside a pass, matching the runtime halt `RILL-R001`. ([#544](https://github.com/rcrsr/rill/pull/544), [#545](https://github.com/rcrsr/rill/issues/545), [#547](https://github.com/rcrsr/rill/pull/547))
- **Annotation and frontmatter grammar matches the parser:** In `docs/ref-grammar.ebnf`, `yaml-char` accepts any character except a line ending, `annotation-arg` accepts expressions and `...` spreads, and `annotation-existence` accepts an optional `&` type. The type after `&` there and in `existence-check` is any type form, such as `list(number)`. ([#747](https://github.com/rcrsr/rill/pull/747))
- **Grammar and reference match the parser:** `docs/ref-grammar.ebnf` and `docs/ref-language.md` now describe pipe-target forms, spread positions, empty literals and dict keys, loop bodies, reserved-word dict keys, and the built-in list, and `docs/ref-language-service.md` now links to the lint rule list. ([#535](https://github.com/rcrsr/rill/issues/535), [#536](https://github.com/rcrsr/rill/issues/536), [#544](https://github.com/rcrsr/rill/pull/544))
- **Timing tests run alone and unit tests get a 30 s timeout:** The wall-clock ratio tests in `packages/core` are named `*.timing.test.ts` and run as their own vitest project after the unit suite, so other files no longer compete for the CPU while a ratio is measured. `tests/runtime/timing-isolation.test.ts` fails a ratio test that is not named that way. The unit project raises vitest's 5 s default timeout to 30 s, which stops CPU-heavy tests such as `call-depth-ceiling.test.ts` from timing out on a busy machine. ([#548](https://github.com/rcrsr/rill/pull/548))
- **Field defaults parse in every inline type position:** A structural type written inline may now carry field defaults wherever a type is accepted, instead of halting with `RILL-P014`: assertions and checks (`-> :dict(a: number, b: number = 0)`, `-> :?dict(...)`, `$x:dict(...)`, `$x:?dict(...)`), capture types (`=> $x:dict(...)`), destructure types (`destruct<$x:dict(...)>`), existence-check types (`.?f&dict(...)`), `use<...>:dict(...)`, typed fn parameters (`fn(x: dict(...)) { ... }`), and closure return and stream resolution types. This matches the grammar and the variable-bound form, which already worked in each position. The same applies to `tuple` and `ordered`. These positions still return the value unchanged and do not fill defaults; use `-> type` to fill them. Defaults stay literal-only. ([#552](https://github.com/rcrsr/rill/issues/552), [#554](https://github.com/rcrsr/rill/pull/554))
- **Field defaults in host signature strings:** A `signature` string may now declare defaults on dict fields and tuple elements, as in `fn(d: dict(a: number, b: number = 0))` and `fn(t: tuple(string, number = 0))`, in parameter and return types. It previously failed registration with `RILL-R091`. The result equals the explicit form's `defaultValue` on the field. Field defaults are string, number, or bool literals. A default that mismatches its field type, or a tuple default that is not trailing, fails registration with `RILL-R091`. ([#552](https://github.com/rcrsr/rill/issues/552), [#554](https://github.com/rcrsr/rill/pull/554))
- **`UNNECESSARY_ASSERTION` matches collection literals to their own type:** The rule now flags `list[1]:list`, `tuple[1]:tuple`, and `dict[a: 1]:dict`. It no longer flags `tuple[1]:list`, which halts with `#TYPE_MISMATCH` at runtime and whose fix removed that halt. It no longer flags a parameterized assertion such as `list[1]:list(string)`, which checks element or field types. It fires only on a bare literal, so `"a".len:string` is no longer flagged. It also leaves an atom or ordered literal alone. ([#552](https://github.com/rcrsr/rill/issues/552), [#554](https://github.com/rcrsr/rill/pull/554))
- **Docs corrections for dict assertion and defaults:** `docs/llm/types.txt` no longer calls `dict(...)` "exact-shape"; `docs/topic-type-system.md` gains a table of how `:T`, `-> T`, and `.^type == T` treat extra and missing dict fields. The defaults section now says `tuple` and `ordered` values may omit trailing defaulted fields while a `dict` value may omit any defaulted field, shows the inline form, and drops an error message the runtime does not emit; `docs/topic-types.md` and `docs/ref-grammar.ebnf` match. `docs/topic-design-principles.md` is headed "Seven Principles", and `docs/ref-llms.txt` links the bundle by its published path `/llms-full.txt`. The bundle preamble links the index by its published path `/llms.txt`, and the summary table shows the current `fold(0, { ... })` form. ([#553](https://github.com/rcrsr/rill/issues/553), [#554](https://github.com/rcrsr/rill/pull/554))

## 0.23.0 - 2026-11-06

### Added

- **Signature shorthand for host functions:** Host functions registered through `toCallable(def)` and `createRuntimeContext({ functions })` now accept `{ signature, fn }` alongside the explicit `{ params, returnType, fn }` form, with optional `annotations` and `description` fields. The `signature` is a string such as `|name: string, n: number = 1|:string`, and it registers the same params, defaults, annotations, and return type as the explicit form, so `^input` and `^output` reflection match. An omitted return type defaults to `any`. Registration halts with `RILL-R091` when the signature fails to lex, parse, or convert to a type structure; when the definition supplies `signature` together with `params` or `returnType`; when `signature` or `description` is not a string; when `annotations` is not an object; or when one annotation key is declared by more than one source, such as the signature and the `annotations` field. The explicit form is still supported. See the [Host API reference](docs/ref-host-api.md). ([#525](https://github.com/rcrsr/rill/issues/525), [#528](https://github.com/rcrsr/rill/pull/528))

### Changed

- **Signature parser errors carry a position and keep signature annotations:** Signature parse errors now end with ` at line:col`, and signature-level `^(key: "v")` annotations are now kept instead of dropped. ([#525](https://github.com/rcrsr/rill/issues/525), [#528](https://github.com/rcrsr/rill/pull/528))
- **Toolchain refreshed:** pnpm 12.9.1 to 12.18.0, vitest and `@vitest/coverage-v8` to 5.1.0, oxlint to 1.91.0, oxfmt to 0.76.0, knip to 6.44.1, lefthook to 2.2.1 (2.2.2 is held back by the `no-downgrade` trust policy), `actions/setup-node` to v7.1.0, `github/codeql-action` to v4.39.3, plus refreshes across the fiddle front-end dependencies, including happy-dom 20.14.5 to 21.0.4. ([#529](https://github.com/rcrsr/rill/pull/529))

## 0.22.0 - 2026-11-05

### Added

- **`TimeoutScheduler` type export:** `@rcrsr/rill` now exports `TimeoutScheduler`, the type of the `scheduler` option on `createRuntimeContext()`. Hosts that inject their own timers no longer need to derive it from `RuntimeOptions`. The `scheduler` option is now documented in the host integration guide and the Host API reference: it drives the `timeout<total:>` and `timeout<idle:>` block timers and the per-call `timeout` option. ([#488](https://github.com/rcrsr/rill/pull/488))
- **Dispatch-boundary policy for extension methods:** Hosts can now enforce which methods from `use<scheme:resource>` imports are callable and transform their arguments and return values. Hosts pass a resolver through the new `filterResolver` option on `createRuntimeContext`; the shipped `resolvePolicy` builds one from a config object and resolves its `"extension.method"` transform references to callables once, at setup. Rules can deny methods (halting with catchable `RILL-R088`), rewrite the first argument via `in` transforms whether it is piped or passed positionally, and rewrite the return value via `out` transforms; a policy needs a `"*"` rule to fail closed. Policy enforcement keys on the callable's resolution identity (branded at `use<>` time; callables returned from a branded call inherit its identity, addressable as `method()` / `method().member`), not the script's capture variable, so renaming does not escape policy, and all call syntaxes pass through the single filter. A callable inside a list or tuple is addressed by the element's zero-based index, counting every element, as in `clients[2].purge` or `method()[2]`. Four more error codes cover setup and branding: `RILL-R086` (a `"*"` rule declares transforms), `RILL-R087` (a transform reference names no mounted callable), `RILL-R089` (a transform re-enters itself), and `RILL-R090` (an extension exceeds the branding member budget). A resolver may implement the optional `policesExtension(extension)` method to skip call-time branding for extensions it does not police; `createConfigFilterResolver` implements it, and a resolver without it brands on every call as before. See the Host API reference and the Dispatch-Boundary Policy section of the host integration guide. ([#128](https://github.com/rcrsr/rill/pull/128), [#451](https://github.com/rcrsr/rill/issues/451), [#456](https://github.com/rcrsr/rill/pull/456), [#457](https://github.com/rcrsr/rill/issues/457), [#458](https://github.com/rcrsr/rill/pull/458))
- **`BUILTIN_ATOMS` export:** `@rcrsr/rill` now exports `BUILTIN_ATOMS`, a frozen `readonly string[]` of the 52 atom names core pre-registers, without the leading `#`. It lists builtins only and excludes atoms hosts add with `registerErrorCode`. Tooling reads it instead of vendoring a copy; the language service's `ATOM_UNREGISTERED` rule now does. See the Host API reference. ([#486](https://github.com/rcrsr/rill/pull/486), [#471](https://github.com/rcrsr/rill/issues/471))

### Changed

- **Untyped callable form retired:** Every callable now carries a real parameter declaration, and arguments always reach `fn` as a name-keyed record. Script-visible changes: `log` takes exactly one argument, so `log` with two or more arguments halts with `RILL-R045` (extras were previously ignored) and spread into `log` follows the normal spread rules; `chain(x)` or `iterate(x)` with no pipe value halts with `RILL-R044` ("Missing argument for parameter 'transform'" or "'closure'") instead of `RILL-R040` or `RILL-R006` with "got missing", and it is a `RuntimeError` that `guard` does not catch, like every typed built-in; `chain($f)` and `iterate($f)` in a non-pipe-target position no longer pick up the implicit pipe value and halt with `RILL-R044`; `log()` with no arguments still halts with `RILL-R044`, but `guard` no longer catches it; spread into `chain` and `iterate` now binds; `getFunctions`, `.^input`, and `^type` now report real parameters for `log`, `chain`, and `iterate`. Host-visible changes: `callable(fn)` called with arguments now halts with `RILL-R045`, so migrate to `toCallable` with declared `params`; property-style `callable(fn, true)` reads the bound dict from `args.self`, not `args[0]`; spread into a zero-parameter host function now halts with `RILL-R001` and the message "Spread not supported for zero-parameter function '<name>'" (previously "built-in function" or "parameter metadata required"); `ctx.functions.set(name, bareFn)` is now a compile error because the map accepts only `ApplicationCallable`. `getFunctions` now lists all built-ins after host functions (previously only `log`, `chain`, and `iterate` were separated, and typed built-ins such as `range` and `json` were listed with host functions), and a host function that overrides a built-in name stays classified as a host function; documentation coverage figures change for contexts that include `log`, `chain`, or `iterate`, because they now carry real params and descriptions; a hand-built `ApplicationCallable` object whose `params` is undefined (not made through `callable()` or `toCallable`) now halts with `RILL-R085` when invoked, spread into, used as a dispatch value, or reflected on (`.params`, `.^input`, `generateManifest`), and `getFunctions` silently omits it, so build callables with `toCallable` or `callable()`; property-style `callable(fn, true)` still receives the bound dict as `self` through property access, pipe targets, and dict dispatch. The `CallableFn` signature is unchanged. ([#523](https://github.com/rcrsr/rill/pull/523))
- **Breaking: `.keys`, `.values`, `.entries` halt on non-dict receivers:** A receiver that is not a dict or ordered value (a number, string, bool, list, tuple, or stream) now halts `RILL-R003` instead of returning an empty list, matching the halt branded values (atoms, type values, datetime, duration, vector) already raised. `??` and `guard` do not recover this halt, so scripts that relied on `[]` for a non-dict must check the receiver before the call, for example `$x -> :?dict ? ($x -> .keys) ! list[]`. ([#524](https://github.com/rcrsr/rill/pull/524))
- **Breaking: uniform argument-count wording and receiver exclusion for type methods:** Arity errors (`RILL-R045`) now count only the arguments the script wrote, for every built-in type method, not just `has`, `has_any`, and `has_all`: `"x" -> .upper(1)` now reads "Function expects 0 arguments, got 1" (previously the receiver inflated both counts to 1 and 2). The noun is also unified across plain functions, closures, and methods: exactly one reads "1 argument", every other count "N arguments" (previously "expects 1 arguments"). Methods flagged to validate their own receiver (such as `.keys`, `.values`, `.year`) used to skip argument validation on a mismatched receiver, silently dropping extra arguments and filling missing ones with an empty value; they now halt with `RILL-R045` for extra arguments and `RILL-R044` for missing ones, like every other method. The `RILL-R045` registry template now reads "Function expects {expectedCount} {expectedNoun}, got {actualCount}" and the `RILL-R044` entry documents the missing-argument case. Hosts or scripts matching the old text must update. Fallback methods dispatched on an unvalidated receiver now also apply parameter defaults and type checks, so `5 -> .iso("x")` halts `RILL-R001` instead of passing the argument through. `.zero` on a non-temporal receiver (for example `5 -> .zero`) now halts `RILL-R003` ("zero requires datetime or duration receiver") instead of returning a datetime. ([#524](https://github.com/rcrsr/rill/pull/524))
- **Breaking: `has`, `has_any`, `has_all` validate arguments like every other method:** These list methods no longer bypass argument marshalling, so their argument errors change message. Missing argument now reads "Missing argument for parameter 'value'" (`has`) or "'candidates'" (`has_any`, `has_all`); extra arguments read "Function expects 1 argument, got 2" (counts exclude the receiver); a non-list `candidates` reads "Parameter type mismatch: candidates expects list, got <type>". Error codes change with them, which breaks hosts or scripts that match on `RILL-R001`: a missing argument now raises RILL-R044 and an extra argument RILL-R045 (previously both were RILL-R001); a non-list `candidates` stays RILL-R001. Hosts or scripts matching the old "has() expects 1 argument" and "expects list argument" text or the old codes must update. ([#524](https://github.com/rcrsr/rill/pull/524))
- **Params-less hand-built callables halt with `RILL-R085` on every path:** Closure type checks (`structureMatches`), `inferStructure`, and `createRuntimeContext({ functions })` now halt with `RILL-R085` for an entry whose `params` is undefined, instead of throwing a raw `TypeError`; `:?closure(...)` checks against a params-less hand-built callable halt the same way, as does `createTestContext`. `getFunctions` still omits such an entry from its listing (documented behavior) rather than halting. `createRuntimeContext` throws `RuntimeError` with `RILL-R085`, and the message reads "Host function '<name>' has no parameter declaration; ...". ([#524](https://github.com/rcrsr/rill/pull/524))
- **Breaking: `RuntimeCallable` and `isRuntimeCallable` removed:** The runtime never constructed the `'runtime'` callable kind, so the `RuntimeCallable` type and the `isRuntimeCallable` guard are gone, and `RillCallable` is now `ScriptCallable | ApplicationCallable`. Hosts that import `isRuntimeCallable` should use `isApplicationCallable`. ([#524](https://github.com/rcrsr/rill/pull/524))
- **Duration `.add` parameter renamed `other` to `dur`:** Datetime and duration `.add` now declare the same parameter name, which a new context-creation check requires of every `skipReceiverValidation` method that shares a name across types. The name is visible in reflection and signature output; positional calls are unaffected. ([#524](https://github.com/rcrsr/rill/pull/524))
- **`CallableFn` context is now `RuntimeContext`:** The `ctx` parameter of `CallableFn` and `ScriptCallable.definingScope` are typed as `RuntimeContext` instead of a private partial interface, so host functions read `ctx.metadata`, `ctx.hostContext`, and other fields without a cast. Scripts see no change. Direct calls to built-in methods or protocol functions with a wrong receiver now halt with `RILL-R003` instead of reading garbage, including datetime and duration compare, format, and serialize. The change breaks source compatibility for hosts that call `fn(args, partialCtx)` or build a `ScriptCallable` with a hand-built partial `definingScope`; pass a full `RuntimeContext` instead. ([#513](https://github.com/rcrsr/rill/issues/513)) ([#514](https://github.com/rcrsr/rill/issues/514)) ([#516](https://github.com/rcrsr/rill/issues/516)) ([#519](https://github.com/rcrsr/rill/pull/519))
- **Non-null and unsafe type assertions banned in shipped source:** `typescript/no-non-null-assertion` and `typescript/no-unsafe-type-assertion` now fail lint in shipped `src/` (tests exempt). Every shipped source file is covered, with no per-file exemptions; the few remaining exceptions are single-line disable comments that state a reason. AST-node casts in the parser, evaluator, and service rules are now replaced by real type checks. ([#501](https://github.com/rcrsr/rill/issues/501)) ([#511](https://github.com/rcrsr/rill/issues/511)) ([#512](https://github.com/rcrsr/rill/issues/512)) ([#515](https://github.com/rcrsr/rill/issues/515)) ([#517](https://github.com/rcrsr/rill/issues/517)) ([#518](https://github.com/rcrsr/rill/pull/518))
- **Assertion removal in shipped source:** Type guards and control-flow narrowing replace the remaining unsafe and non-null assertions in core, the language service, and the fiddle; scripts see no change. Hosts see a few edge-case differences. A host-forged stream whose hidden type sidecar is not a TypeStructure now counts as absent, so a `stream(T)` assertion no longer rejects it. A list element that is `undefined` now halts with `RILL-R002` in `head`, `tail`, and `at`. `compareStructuredFields` returns its fallback when called with mismatched structure kinds. `toNativeValue` halts on an unrecognized value shape instead of returning `{}`. A non-string callable-level annotation `description` now reads as an empty string in function introspection. `marshalArgs` accepts omitted (undefined) argument entries. ([#515](https://github.com/rcrsr/rill/issues/515)) ([#517](https://github.com/rcrsr/rill/issues/517)) ([#520](https://github.com/rcrsr/rill/pull/520)) ([#521](https://github.com/rcrsr/rill/pull/521))
- **Fourteen type-aware oxlint rules enforced at `error`:** `lint` in core, the language service, and fiddle now runs with `--type-aware` (with `oxlint-tsgolint`), enabling `typescript/no-unnecessary-type-assertion`, `strict-boolean-expressions`, `consistent-return`, `strict-void-return`, `return-await`, `unbound-method`, `no-base-to-string`, `switch-exhaustiveness-check`, `no-floating-promises`, `no-unsafe-member-access`, `no-unsafe-assignment`, `no-unsafe-call`, `no-unsafe-return`, and `no-unsafe-argument`. Type-aware mode also activates five `correctness`-category rules, `typescript/restrict-template-expressions`, `no-redundant-type-constituents`, `no-duplicate-type-constituents`, `no-misused-spread`, and `require-array-sort-compare`, and every existing finding is fixed. `return-await` uses the `error-handling-correctness-only` mode. The locked language spec tests are exempt from the unsafe-access, unsafe-assignment, unnecessary-assertion, strict-boolean, unsafe-return, template-expression, and redundant-constituent rules, because the test lock forbids lint-driven edits there. All tests are exempt from `no-base-to-string` and `restrict-template-expressions`, because fixtures interpolate rill values. Two inline `no-base-to-string` disables remain in `src`, each with a reason. The core, service, and fiddle `tests/` trees gain a `tsconfig.json` (the core one extends `tsconfig.test.json`) so the type-aware backend lints them under the project's strict options. `@rcrsr/rill-dev` `baseline.json` now pins the 14 rules at `error`. ([#504](https://github.com/rcrsr/rill/issues/504)) ([#508](https://github.com/rcrsr/rill/pull/508))
- **Eight more oxlint rules enforced at `error`:** `require-await`, `unicorn/prefer-at`, `unicorn/no-useless-undefined`, `unicorn/explicit-length-check`, `unicorn/prefer-string-slice`, `radix`, `no-throw-literal`, and `no-promise-executor-return` now fail lint across the core, language-service, fiddle, and script sources, and every existing finding is fixed. The locked language spec tests are exempt from `require-await`, `unicorn/prefer-string-slice`, `unicorn/no-useless-undefined`, and `unicorn/prefer-at`, because the test lock forbids lint-driven edits there. `@rcrsr/rill-dev` `baseline.json` now pins all eight at `error`. Other changes are internal and leave published behavior as it was. ([#505](https://github.com/rcrsr/rill/issues/505)) ([#508](https://github.com/rcrsr/rill/pull/508))
- **`LifecycleContext` members are function properties:** `LifecycleContext` declares `invalidate`, `catch`, `dispose`, `isDisposed`, `createDisposedResult`, and `trackInflight` as mutable function properties instead of methods, so hosts that implement `LifecycleContext` see stricter parameter variance. ([#508](https://github.com/rcrsr/rill/pull/508))
- **Default-body evaluation order for `.?` and `??`:** The existence check (`.?field`) and the vacant-value default (`?? body`) on a postfix or pipe-target expression now run outside the `try` that guards the value computation, so a halt raised by the default body is no longer evaluated a second time. ([#508](https://github.com/rcrsr/rill/pull/508))
- **Number protocol formats non-numbers as `NaN`:** The number protocol formats a non-number input as `NaN` rather than `[object Object]`, a case protocol dispatch does not reach. ([#508](https://github.com/rcrsr/rill/pull/508))
- **Built-in `iterate` is synchronous:** The `iterate` function body no longer has `async`, so a host that calls it directly gets the chunk synchronously instead of a Promise, and its argument-validation halts throw synchronously instead of rejecting. Script behavior is unchanged. ([#505](https://github.com/rcrsr/rill/issues/505)) ([#508](https://github.com/rcrsr/rill/pull/508))
- **Iterator `done` must be exactly `true`:** Iteration over a step dict now treats an iterator as finished only when `done` is the boolean `true`, where it previously accepted any truthy value. A host or user iterator returning `dict[done: 1, ...]` no longer terminates and loops until the iteration limit, then halts with `RILL-R010`. Conforming iterators are unaffected. ([#508](https://github.com/rcrsr/rill/pull/508))
- **Toolchain refreshed:** pnpm 11.18.0 to 12.9.1 (`packageManager` pin and `engines.pnpm` floor, now `>=12`; pnpm 12 records itself in `pnpm-lock.yaml` under `packageManagerDependencies`, and the committed lockfile passes `--frozen-lockfile` unchanged otherwise), vitest 4.1.11 to 5.0.3 (with matching `@vitest/coverage-v8`), oxlint to 1.86.0, oxfmt to 0.71.0, knip to 6.39.0, `@types/node` to 26.6.4, lefthook to 2.1.16, tsx to 4.23.15, `github/codeql-action` to v4.38.2, plus in-range refreshes across the fiddle front-end dependencies (react and react-dom 19.3.0, vite 8.3.2, happy-dom 20.14.5, `@testing-library/react` 16.3.3, `@vitejs/plugin-react` 6.1.1, `@types/react-dom` 19.3.0). Two vitest 5 changes needed source adjustments: config files are no longer searched in parent directories, so `packages/core` and `packages/service` gain a `vitest.config.ts` that re-exports the root config and keeps the `@rcrsr/rill` source alias in effect for their tests; and global assignments now write through to the happy-dom window, so the fiddle tests stub `localStorage` via `vi.stubGlobal` instead of assigning it. `@rcrsr/rill-dev` 0.2.6 ships the refreshed baseline. ([#448](https://github.com/rcrsr/rill/pull/448), [#461](https://github.com/rcrsr/rill/pull/461))
- **Migrated runtime sites outside `execute()` now throw a fatal halt signal instead of `RuntimeError`:** Runtime error sites moved to the halt builders now throw a `RuntimeHaltSignal` with `catchable: false` and the error id on its `errorId` getter (for example `RILL-R006`). The signal's `message` is the same text prefixed with `#<ATOM>: ` (for example `#RILL_R006: `), and the location is on `.location` rather than appended to the message. `execute()` and `createStepper()` convert it back to a `RuntimeError` with the same error id, message, and location, so their behavior is unchanged. Callers that bypass `execute()` now catch the signal where they previously caught a `RuntimeError`: direct `.fn` calls on `BUILTIN_METHODS` entries, the `next` callable of a `createRillStream` step, and the `BUILT_IN_TYPES` protocol functions called outside `execute()`. Argument-binding errors from `invokeCallable` (`RILL-R001`, `RILL-R044`, `RILL-R045`) still throw `RuntimeError`, so hosts calling it directly handle both. ([#465](https://github.com/rcrsr/rill/pull/465))
- **Language spec tests are type-checked, and runtime tests no longer sleep on real timers:** `typecheck:tests` now covers `packages/core/tests/language/`, so its `@ts-expect-error` directives and fixture shapes are checked against the current API. New `tests/helpers/host.ts` builds complete host-function and parameter definitions. Most real-timer sleeps in `tests/runtime/` now use fake timers, expiry-gated bodies, a stubbed `performance.now`, or a single microtask or `setImmediate` turn. The abort tests in `event-loop-yield.test.ts` and the delay helpers in `evaluator-error-contracts.test.ts` and `config.test.ts` keep real timers because none assert elapsed time. A timeout test in `child-context-time-inheritance.test.ts` called its host function as `$slow()`, which halted on an undefined variable before the timeout could fire; it now calls `slow()`. In `tests/language/`, the `timeout.test.ts` host body now settles only when the timeout aborts it, instead of racing a 500 ms timer, and two async host functions no longer sleep. The fiddle's single-shot 500 ms and 1000 ms execution budgets are gone; the duration test stubs `performance.now` and asserts the exact elapsed value. The language service's `runRules` latency budget now applies to the median of paired per-round ratios against parsing, via a new `measureInterleavedRatioMedian` helper, so a preemption in one series no longer fails a correct run. No language behavior changes. ([#498](https://github.com/rcrsr/rill/pull/498), [#472](https://github.com/rcrsr/rill/issues/472), [#480](https://github.com/rcrsr/rill/issues/480))
- **`@rcrsr/rill-dev` 0.2.8 adds `STD-LINT-11` and `STD-LINT-12`:** consumers can now fail the checks for type-aware lint wiring and for enabling every baseline `error` and `warn` rule. The language packages are unchanged. ([#510](https://github.com/rcrsr/rill/pull/510))

### Removed

- **Stale root-level `tests/` directory and `vitest.workspace.ts`:** Four test files left over from the monorepo migration asserted a pre-monorepo layout (root package named `@rcrsr/rill`, `pnpm@10`, a `src/cli-module-loader.js` that moved to rill-cli) and were never part of `pnpm check`. `vitest.workspace.ts` has been inert since vitest 4 removed workspace files. The one live test among them, the parser `??`-after-postfix check, moves to `packages/core/tests/runtime/parser-postfix-default.test.ts`, and `halt-builders.test.ts` now resolves its source path from the test file rather than the working directory so it passes from any cwd. ([#448](https://github.com/rcrsr/rill/pull/448))
- **Duplicate and low-value runtime tests:** Removed 110 tests that duplicated others, checked self-built literals, or pinned internal layout. ([#491](https://github.com/rcrsr/rill/pull/491))
- **Duplicate and low-value fiddle tests:** Removed 94 fiddle tests that duplicated others, re-tested core language semantics, grepped source files, or asserted the `React.memo` wrapper. `examples.test.ts` now iterates `EXAMPLE_ORDER`, so new examples run automatically. ([#492](https://github.com/rcrsr/rill/pull/492))
- **Duplicate and vacuous tests in the locked language spec:** Deleted `consolidation.test.ts` and `to-shape-removed.test.ts`, collapsed repeated scenarios, and replaced every bare `.rejects.toThrow()` and `/^RILL-R\d{3}$/` match in `tests/language/` with an exact error id. `use-expr.test.ts` now runs the real resolvers, and wall-clock budgets moved to `scalingRatio` tests in `tests/runtime/performance.test.ts`. No language behavior changes. ([#495](https://github.com/rcrsr/rill/pull/495))

### Fixed

- **Type assertion or status probe after a pipe target block was dropped:** A type assertion (`:type`), type check (`:?type`), or status probe (`.!`) directly after a `pass`, `timeout`, `while`, or `do-while` pipe target with no following method call was silently discarded. `:type` and `:?type` now run, so `"a" -> pass { 1 }:number` halts with `#TYPE_MISMATCH`. `.!` now halts with `#INVALID_INPUT` as an unsupported pipe target. ([#518](https://github.com/rcrsr/rill/pull/518))
- **Closure equality failed on nested closures with literal type-argument defaults:** Closures compared unequal, even to themselves (`$a == $a`), when a nested closure's type-argument default was an atom, tuple, dict, ordered, or list literal. Multi-part (interpolated) string defaults also compared unequal. All of these now compare by structure. ([#507](https://github.com/rcrsr/rill/issues/507), [#509](https://github.com/rcrsr/rill/pull/509))
- **`ordered[...]` coerced non-string variable and computed keys:** A variable key or parenthesized computed key in an `ordered[...]` literal was converted with JavaScript `String()`, producing keys such as `"1,2"` or `"[object Object]"`. It now follows the `dict[...]` rule: a value that is not a string halts with `RILL-R002`. A multi-key `list["a", "b"]` key expands to one entry per key instead of the single key `"[object Object]"`, and dict literals used as parameter or type defaults behave the same. Keys that collide after stringification, such as `ordered[list[1, "1"]: 9]`, collapse to one entry whose last value wins at the first position. Literal number and boolean keys are unchanged. ([#506](https://github.com/rcrsr/rill/issues/506), [#509](https://github.com/rcrsr/rill/pull/509))
- **Piping into `use<>` returned the resolved callable uninvoked:** `"x" -> use<host:fn>` returned the callable itself, while `"x" -> $fn` invoked it. A callable resolved by a `use<>` pipe target is now invoked like any callable pipe target: with the piped value as its argument when it has parameters, and with the piped value as `$` when it has none. Non-callable resolved values are still returned unchanged. ([#494](https://github.com/rcrsr/rill/issues/494), [#497](https://github.com/rcrsr/rill/pull/497))
- **Alternative keys returned a raw `null` when every key was missing:** `$d.(a || b)` on a dict with neither key returned a host `null` to the script. It now halts with catchable `RILL-R009` ("Dict has none of the fields 'a', 'b'"), the same error a single missing field raises. `$d.(a || b) ?? fallback` is unchanged. ([#490](https://github.com/rcrsr/rill/pull/490))

- **Closure equality rejected identical closures and ignored loop limits:** Two closures with identical bodies compared unequal when the body contained a type assertion or check, `guard`, `retry` or `timeout` block, atom literal, status probe, `assert`, `error`, `yield`, `pass` block, `use<>` expression, host reference, type constructor, or another node kind without a dedicated comparator. Closures whose `while` or `do-while` loops differed only in `limit` compared equal. Both now compare by structure. ([#489](https://github.com/rcrsr/rill/pull/489))

- **Per-call `timeout` ignored the injected `scheduler`:** The `timeout` option on `createRuntimeContext()` always used the global `setTimeout`/`clearTimeout`, although `scheduler` drove `timeout<total:>` and `timeout<idle:>` blocks. It now runs on `scheduler` when one is set. A host that injects fake timers must advance them for a per-call timeout to expire. ([#489](https://github.com/rcrsr/rill/pull/489))

- **Datetime `.lt`, `.gt`, `.le` and `.ge` accepted any argument:** A non-datetime argument returned `false` instead of halting. These methods now halt with catchable `RILL-R002`, as number and string ordering methods and the `<` operator on datetimes already do. `.eq` and `.ne` still return `false` and `true` for a non-datetime argument. ([#489](https://github.com/rcrsr/rill/pull/489))

- **`emitExtensionEvent` required an unused `onLog` callback:** Its context parameter typed `callbacks` as the full `RuntimeCallbacks`, so a context carrying only `onLogEvent` failed to compile although the function reads nothing else. It now accepts any context whose `callbacks` provide `onLogEvent`. ([#488](https://github.com/rcrsr/rill/pull/488))

- **`createTestContext` ignored extension `dispose` hooks:** `createTestContext` accepted a `dispose` hook next to each extension value and discarded it. `ctx.dispose()` now runs every hook once, after the runtime has shut down, even if the runtime's own dispose rejects. If a hook throws, the remaining hooks still run and `ctx.dispose()` rejects with the first hook failure; if no hook fails, it rejects with the runtime error. ([#487](https://github.com/rcrsr/rill/pull/487), [#473](https://github.com/rcrsr/rill/issues/473))

- **`getFunctions` and `generateManifest` dropped host functions without a `returnType`:** A host function registered from JavaScript without a `returnType` still ran, but `getFunctions` and `generateManifest` threw on it internally and left it out. Both now list it with return type `any`, as untyped parameters already were, and `createTestContext` extension sources do the same. ([#487](https://github.com/rcrsr/rill/pull/487))

- **Importing the error-docs generator rewrote `docs/ref-errors.md`:** `packages/core/scripts/generate-error-docs.ts` ran its generation on import. It now runs only when executed directly, so importing it no longer touches the file. ([#487](https://github.com/rcrsr/rill/pull/487))

- **Fiddle split pane clamped the saved ratio against a fixed width:** `SplitPane` now clamps the persisted split ratio against the measured container bounds instead of a 1000px fallback, and no longer calls `onSplitChange` for arrow-key presses at a bound. ([#487](https://github.com/rcrsr/rill/pull/487))

- **`RILL-R045` registry entry disagreed with the thrown error:** The message template read `Expected {expected} args, got {actual}`, while the runtime throws `Function expects N arguments, got M` with `expectedCount` and `actualCount` in its context. The template now matches, and its example uses current syntax. The error-handling guide also stated that a call after `dispose()` returns a `#DISPOSED` value; such a call halts non-catchably with `#DISPOSED`, and the guide now says so. ([#487](https://github.com/rcrsr/rill/pull/487))

- **Closure `==` ignored `??` defaults and typed existence checks:** Closures whose bodies differed only in a `??` default or a typed existence check compared equal, so `|x|{ $x ?? 1 }` equalled `|x|{ $x ?? 2 }` and `$x.?a&string` equalled `$x.?a&number`. Closure equality now compares both, and each pair is unequal. ([#486](https://github.com/rcrsr/rill/pull/486), [#484](https://github.com/rcrsr/rill/issues/484))

- **`ATOM_UNREGISTERED` warned on atoms core registers:** The rule checked a hand-copied 35-name set that lacked atoms core registers, so `#RILL_R012`, `#RILL_R043`, `#RILL_R060`, `#RILL_R064`, `#RILL_R065`, `#RILL_R066`, `#RILL_R085`, `#RILL_R088`, `#RILL_R089`, `#RILL_R090`, and others produced false warnings. It now reads `BUILTIN_ATOMS` from `@rcrsr/rill`. Atoms a host registers with `registerErrorCode` still warn, since lint cannot see them. ([#486](https://github.com/rcrsr/rill/pull/486), [#471](https://github.com/rcrsr/rill/issues/471))

- **CPU-bound scripts no longer block host timers and abort signals:** The host abort timer, `AbortSignal.timeout`, and `timeout<total:>`/`timeout<idle:>` never fired while a script ran without awaiting a host call, because evaluation starved the Node event loop. Evaluation now periodically yields to the host event loop, so those timers and signals fire during CPU-bound scripts, within roughly the yield interval plus the current step. A CPU-bound `timeout<total:>` body now halts with catchable `#RILL_R082`. Other host timers and I/O callbacks now run between evaluation steps, and `pass<async: true>` bodies and host streams progress. One synchronous built-in operation, such as a regex match or a very large string or list build, still runs to completion and cannot be interrupted; run rill in a worker thread or child process the host can terminate to hard-bound those. The per-call `timeout` runtime option now also fires during CPU-bound built-ins such as `seq` and `fold`, producing catchable `RILL-R012`; it does not cancel the abandoned work, which keeps running. In a `timeout` block, when the host abort signal and the block timer both fire, the host abort now wins (`#DISPOSED`) instead of the timeout error. No public API changes. See the Cancellation section of the host integration guide. ([#470](https://github.com/rcrsr/rill/pull/470))

- **Scripts could read internal fields of branded runtime values:** Field, computed-key, bracket, existence, alternatives, destructure, dispatch, and conversion access on type values, atoms, vectors, datetimes, durations, and streams used to return internal runtime objects, such as a type value's `structure`, an atom's registry record, a vector's raw `Float32Array`, or a stream's resolve function. These reads now halt with the existing access, conversion, or dispatch error. `.?` returns `false` and `??` returns its fallback. Stream steps still expose `done`, `value`, and `next`, and type values keep `.name` and `.signature`. `formatValue` no longer renders a JavaScript function's source, so interpolation and halt messages cannot leak host code. Reflecting on a callable with no return type halts with `INVALID_INPUT` instead of throwing a raw `TypeError`, and `structureMatches` reports no match. Hosts calling `toNative` or `toNativeValue` on a callable without a return type now catch a `RuntimeHaltSignal` carrying `INVALID_INPUT` where they previously caught a `TypeError`. Bracket access on a stream (`$s["done"]`) reads the step fields like the other access forms, and dict spread in `dict[...]` and `ordered[...]` literals accepts only plain dicts and ordered values. ([#469](https://github.com/rcrsr/rill/pull/469))

- **Scripts could call extension methods the host policy denied:** A script could resolve a host function through `use<ext:...>`, forge a callable from it with `-> dict(__type: ...)`, and call a method the dispatch-boundary policy denied. `extResolver` and `contextResolver` now descend only through plain rill dicts; a path into any other value halts with `RILL-R053` or `RILL-R063`, surfaced to scripts as a catchable `RILL-R056`. A callable as the final segment still resolves, so `use<ext:kb.search>` works. `use<>` halts with `RILL-R056` when any resolver returns a JavaScript function, symbol, or bigint. Reserved brand keys, including the newly reserved `__rill_field_descriptor`, are rejected with `RILL-R002` as `dict(...)`/`ordered(...)` field names and as annotation keys; reserved method names such as `len` stay allowed. ([#468](https://github.com/rcrsr/rill/pull/468))

- **`fan`, `filter`, and keyed `sort` no longer halt with `RILL-R010` on 1,000 or more elements:** A flat `fan` or `filter` over 1,000+ elements without a `concurrency` option halted with "Call depth exceeded 1000", though no call was nested, because every concurrently running body counted toward `maxCallDepth` as if nested. The same happened for `fan`/`filter` with a `concurrency` value at or above `maxCallDepth`, for keyed `sort` over a list longer than `maxCallDepth`, and for `sort` over a dict with more keys than `maxCallDepth`. Each concurrent branch now measures its own nesting, starting from the depth of the call that started it, so a flat operation completes as `seq` does while the concurrent bodies plus their nested calls in flight stay within `maxCallDepth` + 10,000; pass `concurrency` for wider bodies that call closures. Recursion through a `fan`, `filter`, or `sort` body still halts at `maxCallDepth`. A new run-wide calls-in-flight ceiling of `maxCallDepth` + 10,000 (11,000 by default) bounds recursion that fans out at each level: it halts with a fatal `RILL-R010` ("Calls in flight exceeded N") that `guard` and `retry` cannot recover, instead of exhausting host memory. `createChildContext` gains an optional `forkCallDepth` boolean in its overrides; when `true`, the child gets its own depth counter seeded from the parent's current depth. `RuntimeContext` gains a `callsInFlight` field, shared by reference with every child context. ([#466](https://github.com/rcrsr/rill/issues/466), [#467](https://github.com/rcrsr/rill/pull/467))

- **`__proto__` keys in host signature annotations and dict rebuilds:** A host function signature such as `|^(__proto__: "x") a: string|` used to drop the annotation and reparent the param's `annotations` object; `parseSignatureRegistration` now stores the key as an own property. The same bracket-assignment pattern is replaced with `setDictField` in `execute.ts` (halt-to-`RuntimeError` context), `context.ts` (type method dicts), and `test-context.ts` (extension resolver config). ([#462](https://github.com/rcrsr/rill/pull/462))

- **LLM style example and published-doc identifiers:** `docs/llm/style.txt` showed `!$.name -> .empty`, which negates a string and halts because unary `!` binds tighter than `->`; it now reads `!($.name -> .empty)`, and `docs/ref-llms-full.txt` is regenerated. Internal workflow identifiers are removed from the published docs and `docs/ref-grammar.ebnf`; the facts and rill error codes are unchanged, and the `ref-config-api` error table drops its id-only Code column. ([#459](https://github.com/rcrsr/rill/pull/459))

- **Streams of exactly 10,000 chunks no longer halt at the iteration ceiling:** Host streams from `createRillStream` and script generator streams of exactly 10,000 chunks used to halt with `RILL-R010`, one chunk short of the ceiling, because the stream's initial value-less step counted toward it. A 10,000-chunk stream now completes and the 10,001st chunk halts, matching iterators and the documented ceiling, in `seq`, `acc`, `fold`, `take`, and `skip`. `take(10000)` on a 10,000-chunk stream now returns all 10,000 chunks instead of halting after 9,999, and a stream that keeps producing value-less steps still halts at the ceiling. ([#464](https://github.com/rcrsr/rill/issues/464), [#465](https://github.com/rcrsr/rill/pull/465))
- **Flaky scaling-ratio tests:** The operator overhead and nested-expression scaling tests no longer fail under parallel load. They run at larger sizes and take the best of 11 runs. ([#496](https://github.com/rcrsr/rill/pull/496))

## 0.21.0 - 2026-09-09

### Added

- **`BARE_CALLABLE_BODY` checker rule:** The language service now warns when a bare builtin or host function name is passed as the body of `seq`, `fan`, `fold`, `filter`, or `acc`, as in `seq(log)`. A bare name in argument position parses as a zero-argument call, so the operator receives that call's result rather than a callable and halts at runtime with a body-must-be-a-closure error. The rule inspects only the body slot, so a zero-argument call in `fold`'s initial-value slot does not fire. The suggested fixes are a closure wrapper, a `$variable` reference, or a namespaced `ns::name` reference. The registry now holds 42 rules. ([#445](https://github.com/rcrsr/rill/pull/445))
- **`@rcrsr/rill-dev`:** New published package carrying the ecosystem's shared development assets — the standards checker, the custom oxlint rules, and `REPO-STANDARDS.md` — replacing the `dev/` directory that was copied into each repository. It versions independently of the language; see [`packages/dev/CHANGELOG.md`](packages/dev/CHANGELOG.md). ([#152](https://github.com/rcrsr/rill/pull/152))
- **`scripts/bootstrap.sh`:** Brings a fresh clone to build-ready via `pnpm bootstrap`. Asserts the Node and pnpm floors declared in `engines`, installs against the committed lockfile, then builds. It reads those floors from the manifest rather than hardcoding them, so it does not go stale when a floor moves. It does not install git hooks; `prepare` already does that.
- **Release SOP:** Documents the dual-track release process for the language and development tooling. ([#251](https://github.com/rcrsr/rill/pull/251))
- **Type-aware dict keys:** A number key, a boolean key, and a string key with the same printed form are now distinct dict entries, and dispatch (`value -> dict`) matches by value and type. Existing string-keyed dicts are unchanged. ([#330](https://github.com/rcrsr/rill/pull/330))
- **Host-stream early-termination disposal guarantee:** A host stream's `dispose` callback now runs exactly once whichever way a collection operator stops consuming the stream — it drains the stream (`seq`, `fan`, `skip`, `stop_when`), stops early (`take`, `break`), or halts — and it runs before the consuming expression returns. A stream stepped by hand with `.first()`/`.next()` is disposed only when a step reaches the end; an abandoned hand-stepped chain is not. Previously `take(n)` that stopped before draining the stream never disposed, leaking one resource per call in long-running hosts. Documented at `createRillStream` in the Host API reference. ([#391](https://github.com/rcrsr/rill/issues/391)) ([#399](https://github.com/rcrsr/rill/pull/399))

### Changed

- **No truthiness:** Logical operators `&&` and `||` now require boolean operands, halting on non-bool values; `.empty` halts on numbers and booleans; and `??` passes present `0` and `false` through instead of vacant. The datetime/duration `.empty` factory is renamed to `.zero`, and `isTruthy` is removed from the public API. ([#250](https://github.com/rcrsr/rill/pull/250))
- **Releases split into two tag namespaces, and tags are checked against the manifest:** `v*` publishes `@rcrsr/rill` with `@rcrsr/rill-language-service` as before; `dev-v*` publishes `@rcrsr/rill-dev` alone, so revving the tooling no longer mints a language version carrying no language change. Both tags must now equal the version in the manifest they release — root for `v*` — or the job fails before publishing, where previously a tag nobody bumped cut a GitHub Release that shipped nothing. ([#152](https://github.com/rcrsr/rill/pull/152))
- **Root `check` now runs the complete check set:** It previously delegated to `pnpm -r run check` plus `test:rules`, and `-r` excludes the workspace root, so `check:format`, `check:deps`, and `check:versions` were reachable only from CI. Running `pnpm check` locally now exercises all of them. Contributors may see failures that CI was already catching.
- **Lint scope extended to `tests/`:** `packages/core`, `packages/service`, and `packages/fiddle` now lint `src/` and `tests/`. Zero new findings; the existing `.oxlintrc.json` overrides already anticipated the wider scope. The `unicorn` plugin is now listed explicitly, since naming a `plugins` array replaces oxlint's defaults and left it silently inactive.
- **`packages/fiddle` is typechecked in CI:** Its `check` script now runs `typecheck` between `build` and `test`. `vite build` does not typecheck, so `tsc --noEmit` was previously unreachable from `pnpm -r run check`.
- **Release publishes with provenance and tolerates a registry conflict:** `pnpm publish` now passes `--provenance`, binding each published version to its source commit and build; the `id-token: write` permission was already granted and unused. The publish step also handles the registry's conflict response as already-published rather than failing, and sets `set -o pipefail` so a failed publish cannot report success through the pipe.
- **Supply-chain policy enforced on install:** `pnpm-workspace.yaml` sets `minimumReleaseAge: 1440` and `trustPolicy: no-downgrade`, so a dependency version published inside the cooling window, or one whose trust evidence weakened, fails the install. All 314 lockfile entries pass today.
- **Every GitHub Action pinned to a commit SHA:** All 14 `uses:` references across the six workflows now pin a full SHA with the release in a trailing comment. A major tag is mutable, so `@v5` can be retargeted and a run executes different code with no diff in the repository.
- **Toolchain refreshed:** pnpm 11.11.0 to 11.18.0, oxfmt to 0.61.0, oxlint to 1.76.0, knip to 6.29.0, plus in-range refreshes across the fiddle front-end dependencies. `engines.pnpm` now declares `>=11`.
- **Type-system and value corrections:** Several behaviors were corrected to match the language's documented rules and its own principles. `dict[]` no longer compares equal to non-dict values (`dict[] == 5` is `false`). String `.len`, `.head`, `.at`, `.split("")`, and `slice<>` count Unicode code points, so `"😀".len` is `1` and no operation returns a lone surrogate. `string -> number` accepts only clean decimal, float, scientific, and `±Infinity`, rejecting hex/octal/binary and whitespace-padded input. Union type equality is order-insensitive. Dynamic field access on a missing key or a non-dict halts instead of returning a null value (with `??` and `.?` still coalescing and probing). A number or boolean existence-check key returns a bool instead of halting. ([#330](https://github.com/rcrsr/rill/pull/330))

- **Trailing commas rejected in collection literals:** `list[1, 2,]`, `dict[a: 1,]`, `tuple[1,]`, `ordered[a: 1,]`, and the bare `[1, 2,]` forms are now parse errors, matching the grammar and the existing behavior of call and parameter lists, which never accepted one. Multi-line literals are unaffected as long as the last element carries no comma. ([#433](https://github.com/rcrsr/rill/issues/433)) ([#442](https://github.com/rcrsr/rill/pull/442))
- **Line continuation covers every documented token:** A trailing `->`, `=>`, `?`, `!`, `.`, `.!`, `:`, or `^(` before a newline now continues the statement, as the reference's newline table already stated. Only the arithmetic and logical half of that table worked before. ([#422](https://github.com/rcrsr/rill/issues/422)) ([#442](https://github.com/rcrsr/rill/pull/442))

### Fixed

- **Parser, stdlib, and error-message corrections:** Postfix access now chains after a `pass` block, a do-while loop, and a literal-chain `.?field`; a capture target followed by `[i]` or `.field` is a parse error rather than two statements. A non-postfix conditional branch (`true ? 1 + 1 ! 2`) is a parse error naming the fix instead of a misleading runtime negation error. Bare `.?` yields a bool, and `.?` followed by a non-identifier is a parse error. `dict[...$d]` and `ordered[...$o]` spread their entries instead of producing a key named `...`. `sort` halts `#INVALID_INPUT` when the key extractor returns a vacant value. `fan`, `filter`, and `batch` halt on an unknown option key. A leading UTF-8 BOM is skipped, a bare CR inside a single-line string is rejected like LF, a malformed `----` frontmatter closer names the delimiter, and `while (c)` followed by a newline and `{ body }` parses. Trace frames report their real origin instead of always `host`; missing-argument, tuple `slice`/`destruct`, dict-literal `.bogus`, datetime component, and `.iso()` offset messages name the right thing. ([#423](https://github.com/rcrsr/rill/issues/423), [#424](https://github.com/rcrsr/rill/issues/424), [#426](https://github.com/rcrsr/rill/issues/426), [#427](https://github.com/rcrsr/rill/issues/427), [#429](https://github.com/rcrsr/rill/issues/429), [#431](https://github.com/rcrsr/rill/issues/431), [#432](https://github.com/rcrsr/rill/issues/432), [#433](https://github.com/rcrsr/rill/issues/433)) ([#442](https://github.com/rcrsr/rill/pull/442))
- **LLM reference and host-integration docs:** Removed the `seq(log)` bare-callable body form that never parsed as a callable, the nonexistent `atom(name)` call form, and a JSON-parse anti-pattern built on an impossible `string -> :dict` assertion; corrected the `CallableFn` signature in the host integration guide to the named-record form; added the unregistered-atom `#R001` collapse to the cheatsheet. ([#425](https://github.com/rcrsr/rill/issues/425), [#435](https://github.com/rcrsr/rill/issues/435)) ([#442](https://github.com/rcrsr/rill/pull/442))
- **Documentation correctness:** Host API and integration documentation corrected to match the implementation, including error-statement syntax and API exports. Removed a dead CHANGELOG link from generated content. ([#334](https://github.com/rcrsr/rill/pull/334))
- **DX tooling defects:** Resolved 14 open defects in the example harness, build scripts, standards checker, lint rules, CI workflows, and git-hook configuration. ([#245](https://github.com/rcrsr/rill/pull/245))
- **Runtime and type-system defects:** Resolved 28 correctness defects across stream closures, iterators and slicing, argument binding, error recovery, the type system, temporal values, and string handling. Highlights: a stream-closure deadlock and a partial-consume hang, `take`/`skip` off-by-one on host streams, prototype pollution reaching `Object.prototype` through dict access, an uncatchable host timeout, and a raw `RangeError` escaping `guard` from out-of-range datetimes. ([#330](https://github.com/rcrsr/rill/pull/330))
- **NAMING_SNAKE_CASE autofix:** Now rewrites all capture references when fixing the name, and withholds the fix when a rename would create dangling references across scopes, collide with an existing name, or break dynamic dict-key access. DiagnosticFix gains an optional additionalEdits array to carry the reference-site edits. ([#163](https://github.com/rcrsr/rill/pull/163))
- **CodeQL warnings:** Resolved in core runtime and language service. Changes are behavior-preserving. ([#164](https://github.com/rcrsr/rill/pull/164))
- **Parser and lexer defects:** Reserved words now parse as bare dict keys (dict[error: 1]); unterminated double-quoted strings halt at the lexer (RILL-L001) instead of lexing as valid. Exported parser state helpers throw ParseError, and recursion depth is guarded with RILL-P015. ([#241](https://github.com/rcrsr/rill/pull/241))
- **Parser and lexer correctness:** Pipe-field chains, escape sequences, and statement continuation now parse. Dangling dots halt; AST spans corrected. ([#331](https://github.com/rcrsr/rill/pull/331))
- **Eight open runtime defects resolved:** `onLog` now defaults to a no-op instead of printing to `console.log`; pass a callback to keep output. `RillError.withContext()` augments an error without mutating the readonly context or source ID of the original. `trackInflight` observes and drops post-dispose promise rejections so they never go unhandled. `EMPTY_BOUND_ARGUMENTS`'s `params` map is typed `ReadonlyMap` so the frozen singleton cannot be mutated through the typed surface. `hydrateFieldDefaults` and `hydrateNested` are unified into one structure walker, removing drift between the two while preserving each caller's missing-field and keep-extras behavior. `bindOrdered()` makes missing-parameter holes explicit at all four call sites instead of an implicit gap. `arrayEquals<T>` replaces the duplicated index-loop comparators. A bare `.!` probe no longer allocates a status object it discards. ([#242](https://github.com/rcrsr/rill/pull/242))
- **12 language-service defects resolved:** `getChildren` now visits property-access, dict-key, and type-arg children that `astChildren` already covers in core, closing the parity gap between the two traversals. `LOOP_ACCUMULATOR` looks up the loop condition's precomputed `referenceStart`/`referenceEnd` window via `context.facts.bySubtree.get(loop.condition)` and slices `referenceLog`, instead of re-walking the condition with its own `collectVariableReferences`. `use-default-operator`'s `hasExistenceCheck` now recurses via the exported `walkAst` instead of an `Object.keys` walk, so it no longer risks a `RangeError` on deeply nested ASTs. `semanticTokens` replaces the linear `collectTypeNameSpans`/`isSpanWithin` scan with a sorted, binary-searchable `buildTypeNameCoverage`/`isCoveredByTypeNameSpan`. `runRules` buckets enabled rules by `NodeType` up front in `buildEnabledRuleBuckets`, replacing a per-node `nodeTypes.includes` scan across all registered rules with a single `Map` lookup. `getHover` only calls `hoverForClosureCall` for `capture` bindings, since `introspectHandlerFromAST` never matches other binding kinds, and reads `declaredType` directly from `resolveScopeAt`'s `Binding` instead of re-walking the AST via the removed `findDeclaredTypeRef`. `findBracketAccessSegmentAt` scopes its `walkAst` call to the single top-level statement containing the offset via the new `findContainingStatement`, instead of walking the whole script. `resolveScopeAt` and `findVisibleBinding` share one AST walk through the new `computeScopeState`, which also determines closure-body enclosure, removing the second full-AST pass `isInsideClosureBody` used to require. `SPACING_OPERATOR` drops its inert `Capture`/`checkCaptureSpacing` branch, documented as dead since `CaptureNode.span` no longer covers the `=>` token, and `checkOperatorSpacing` scans the masked span text directly instead of building a `RegExp` per node. `implicit-dollar-closure` and `implicit-dollar-function` share their diagnostic construction through the new `bareDollarSingleArgDiagnostic` helper. `types-assertion`'s `buildFix` searches for the type-annotation colon starting after the operand's own span end via the new `advancePosition`, instead of from the start of the assertion text, so a colon inside a string-literal operand is no longer mistaken for the type separator. ([#243](https://github.com/rcrsr/rill/pull/243))
- **Language service checker and formatter correctness:** Fixed ten checker rule false-positives (`CLOSURE_BARE_DOLLAR` on the dict-bound closure idiom, `ATOM_UNREGISTERED` on pre-registered runtime atoms, `USE_DEFAULT_OPERATOR` on non-verbose-default conditionals, `LOOP_OUTER_CAPTURE`/`AVOID_REASSIGNMENT` on sibling loops reusing a local name, `THROWAWAY_CAPTURE` on dynamic field-key references, `SPACING_OPERATOR` on operator-like text inside comments), a mis-scoped `NAMING_SNAKE_CASE` auto-fix that could rewrite a reference belonging to a different declaration, an unparseable `USE_EMPTY_METHOD` suggestion, a `STATUS_PROBE_NO_FIELD` message stating the wrong semantics for bare `.!`, and a formatter bug that trimmed trailing whitespace inside triple-quoted string literals. ([#333](https://github.com/rcrsr/rill/pull/333))
- **Fiddle playground:** Resolved 12 defects including reachable code-share functionality, all examples accessible from the dropdown, split-divider touch interaction and ARIA bounds corrected, React StrictMode compliance, and per-keystroke overhead eliminated. ([#246](https://github.com/rcrsr/rill/pull/246))
- **Core defect fixes:** Invalid regex patterns in string methods now halt with catchable #INVALID_INPUT instead of silently returning wrong data. Injected timezone, clock, and scheduler now consistently apply in nested bodies. Consumers will see a behavior change: a malformed pattern passed to `.replace`, `.replace_all`, `.match`, or `.is_match` previously ran to completion, returning the original string, `{}`, or `false`; it now halts with `#INVALID_INPUT` and must be wrapped in `guard`, `retry`, or resolved with `??` to recover. ([#247](https://github.com/rcrsr/rill/pull/247))
- **`RillError` category and message fixes:** RILL-R078 through RILL-R081 now report `category: 'runtime'` on the public `RillError` instead of `'parse'`, matching where the errors are actually raised. Consumers will see a behavior change: code checking `category === 'parse'` for these four IDs must check `'runtime'` instead. `RillError` gains a public `rawMessage` field holding the message as constructed, before the " at {line}:{column}" location suffix is appended; `toData().message` now returns `rawMessage` instead of the truncated, location-suffixed `Error.message`. ([#247](https://github.com/rcrsr/rill/pull/247))
- **Stdlib correctness:** Fixed 12 defects in string, datetime, error, and parser. ([#332](https://github.com/rcrsr/rill/pull/332))
- **Fiddle and docs correctness:** Ctrl/Cmd+Enter executes scripts, Web Worker timeout prevents runaway hangs, output panel fixed, atom literal documentation corrected. Syntax highlighter now disambiguates atom literals (`#TODO`) from line comments and tracks interpolation depth while skipping string content, so an unmatched `{` or `}` inside a string no longer misdetects the string's end. ([#335](https://github.com/rcrsr/rill/pull/335))
- **Parser and runtime error-halting:** Eight defects in parser, runtime, types, and stdlib that previously crashed or silently misparsed now halt with registered error IDs. Consumers will see a behavior change on each of these paths: dict literals previously let a script forge a callable, type, or datetime value by writing one of the eight runtime brand keys (`__type`, `__rill_atom`, `__rill_tuple`, `__rill_vector`, `__rill_datetime`, `__rill_duration`, `__rill_ordered`, `__rill_type`) as a key; all four dict key-evaluation paths now reject these keys with `RILL-R002`. An else-less conditional whose false branch has no bound `$` previously leaked a raw `null`; it now halts `RILL-R005`, matching bare `pass`. `log()` with no arguments previously returned `null`; it now halts `RILL-R044`. `tuple -> list` on mixed element types previously produced a list that could crash later in `inferStructure`; it now halts `RILL-R002` with the same message as the list literal. `take` and `skip` over a host stream previously skipped the chunk-type check that `seq` and `fan` already enforce; they now halt `#TYPE_MISMATCH` on the first divergent chunk. A malformed `SchemeResolver` result — not an object, with no valid `kind`, or `kind: 'value'` with no `value` — previously fell through to the source branch or returned `undefined`; it now halts `RILL-R056`. `isDictStart` previously miscounted nesting depth for `dict[`, `list[`, `tuple[`, and `ordered[` openers, misparsing a collection literal inside a multi-key dict key; it now counts all four openers and parses correctly. `.match`, `.replace`, `.replace_all`, and `.is_match` now compile their pattern with the `u` (unicode) flag so astral characters match as one code point instead of yielding lone surrogates; unicode-mode regex compilation is stricter about escape sequences than the previous behavior, so a pattern with a superfluous backslash escape on an ordinary character — previously accepted silently as a literal — now throws a `SyntaxError` surfaced as `#INVALID_INPUT`. ([#397](https://github.com/rcrsr/rill/pull/397))
- **Parser and type-system correctness:** Eleven defects fixed in closure and conditional newline handling, type validation, vacancy coalescing, signature matching, and parameter defaults. ([#398](https://github.com/rcrsr/rill/pull/398))
- **`toNative()` typed dict keys:** No longer collapses number and boolean dict keys onto their string form; typed keys are preserved under a reserved `__rill_typed_keys` field. All-string dicts are unchanged. `dict["__rill_typed_keys": ...]` now halts as a reserved brand key. ([#398](https://github.com/rcrsr/rill/pull/398))
- **Parser, runtime, and stdlib correctness:** Resolved 12 validated defects across the lexer, runtime evaluator, and standard library. Highlights: `fan`/`filter` with a fractional `concurrency` in (0,1) exhausted the heap instead of halting; `take(n)` on a host stream leaked the source by never disposing on early stop; `.first()` and `sort` on a fresh host stream iterated the stream internal fields; `.at` out-of-bounds and `.head`/`.tail` on an empty list escaped `guard`; a `return` inside a conditional or `do…while` condition was swallowed into the condition value; `$d.a()` on a non-callable field returned the field instead of halting; dynamic access `$d.$k`/`$d.(expr)` with a number or boolean key halted on a typed-key dict; `"hello" -> $.upper` failed in pipe-target position; identifiers named after `Object.prototype` members (`toString`, `valueOf`, `constructor`) lexed as a JS function instead of an identifier; the `RILL_R012` timeout atom was unregistered, so `.!code` reported `R001`; `.^description` returned `dict[]` instead of `""` when absent; and `"ok" -> atom` and `invalidate({ code: 'ok' })` minted the reserved `#ok` sentinel. ([#336](https://github.com/rcrsr/rill/issues/336), [#354](https://github.com/rcrsr/rill/issues/354), [#367](https://github.com/rcrsr/rill/issues/367), [#368](https://github.com/rcrsr/rill/issues/368), [#370](https://github.com/rcrsr/rill/issues/370), [#371](https://github.com/rcrsr/rill/issues/371), [#372](https://github.com/rcrsr/rill/issues/372), [#373](https://github.com/rcrsr/rill/issues/373), [#375](https://github.com/rcrsr/rill/issues/375), [#388](https://github.com/rcrsr/rill/issues/388), [#389](https://github.com/rcrsr/rill/issues/389), [#391](https://github.com/rcrsr/rill/issues/391)) ([#399](https://github.com/rcrsr/rill/pull/399))
- **Lexer, parser, and stdlib correctness:** Resolved 12 validated defects. Lexer: `$1`, `1_000`, and `1abc` now halt at lex time with `RILL-L003` naming the offending token instead of splitting into two tokens and surfacing a misleading runtime error; a `{` or `}` inside a string literal nested in an interpolation no longer desyncs the brace scan; a triple-quoted string strips a leading `\r\n` as well as `\n`. Parser: a malformed atom such as `#Foo` in expression position now reports `RILL-P004` in both strict and recovery modes instead of silently executing; closure-parameter and structural-field defaults accept negative numbers, `list[]`/`dict[]`/`tuple[]`/`ordered[]` literals, and atoms; `slice<1::2>` parses. Runtime: spreading an empty tuple or dict into a single untyped-parameter closure reports `Missing argument` instead of `Undefined variable`. Stdlib: `.replace` and `.replace_all` insert the replacement literally instead of expanding JavaScript `$`-substitution patterns; `.pad_start` and `.pad_end` measure length in code points, matching `.len`; `duration.multiply` halts on fractional months or a non-finite result instead of producing a duration the constructor would reject; `batch` halts `#TYPE_MISMATCH` on a non-dict options argument or a non-bool `drop_partial`; `datetime("…T24:00:00Z")` halts `#INVALID_INPUT` instead of rolling to the next day. ([#356](https://github.com/rcrsr/rill/issues/356), [#357](https://github.com/rcrsr/rill/issues/357), [#358](https://github.com/rcrsr/rill/issues/358), [#360](https://github.com/rcrsr/rill/issues/360), [#361](https://github.com/rcrsr/rill/issues/361), [#363](https://github.com/rcrsr/rill/issues/363), [#364](https://github.com/rcrsr/rill/issues/364), [#365](https://github.com/rcrsr/rill/issues/365), [#369](https://github.com/rcrsr/rill/issues/369), [#376](https://github.com/rcrsr/rill/issues/376), [#386](https://github.com/rcrsr/rill/issues/386), [#394](https://github.com/rcrsr/rill/issues/394)) ([#400](https://github.com/rcrsr/rill/pull/400))
- **Parser, runtime, stdlib, and docs correctness:** Resolved 11 validated defects. Parser: keyword names (`true`, `false`, `break`, `return`, `yield`, `pass`, `assert`, `error`, `guard`, `retry`, `while`, `do`) now parse after `$` as variable names, closure parameters, capture targets, closure calls, destruct patterns, `.$field`, `use<$x>`, and `:$type`; `ordered[-1: "x"]` parses instead of misfiring the missing-key guard on a leading `-`; an interpolation error inside a double-quoted string reports the correct source column instead of drifting left by one per preceding escape sequence. Runtime: any arithmetic result that is not finite now halts `#INVALID_INPUT` instead of silently producing `NaN`/`Infinity`, and `"Infinity"`/`"-Infinity" -> number` halt the same way `"NaN" -> number` already did; all eight dict method names (`len`, `first`, `empty`, `eq`, `ne`, `keys`, `values`, `entries`) are reserved as dict keys instead of three, closing a divergence where dot access resolved the method and bracket access resolved the field on the same dict; `getFunctions` reports a script closure's declared return type and reads the `^("description")` shorthand instead of hardcoding `returnType: 'any'` and an empty description. Stdlib: `.iso` pads a negative year's digits instead of its sign and emits ISO 8601 expanded-year notation, so years outside `0..9999` round-trip through `datetime()`. Docs: corrected the documented `enumerate` signature, the `ordered-element` grammar rule, dict `sort`'s default-key behavior, and which halts `guard` catches. ([#359](https://github.com/rcrsr/rill/issues/359), [#380](https://github.com/rcrsr/rill/issues/380), [#382](https://github.com/rcrsr/rill/issues/382), [#387](https://github.com/rcrsr/rill/issues/387), [#377](https://github.com/rcrsr/rill/issues/377), [#383](https://github.com/rcrsr/rill/issues/383), [#385](https://github.com/rcrsr/rill/issues/385), [#393](https://github.com/rcrsr/rill/issues/393), [#381](https://github.com/rcrsr/rill/issues/381), [#384](https://github.com/rcrsr/rill/issues/384), [#395](https://github.com/rcrsr/rill/issues/395)) ([#401](https://github.com/rcrsr/rill/pull/401))
- **Runtime, parser, stdlib, and host-boundary correctness:** Resolved 6 validated defects. Parser: AST node spans now end at the last consumed token instead of the next unconsumed one (~35 sites; hover/selection in the language service no longer bleed onto the next line). Runtime: dict iteration and formatting use one canonical key order (string keys lexical, then number keys ascending, then booleans false before true) so equal dicts give equal `.keys`/`.values`/`.entries`/`seq`/`enumerate`/`-> string`; host function return values are validated at the call boundary and `undefined`, `null`, `Symbol`, `Date`, `Map`, `Set`, and nested leaks halt with the new `RILL-R085`; `generateManifest` always emits parseable rill (explicit return type, defaults never emitted). Stdlib: `createTestContext` throws `ExtensionBindingError` at construction for unparseable bindings instead of a late `RILL-R056`. ([#378](https://github.com/rcrsr/rill/issues/378), [#392](https://github.com/rcrsr/rill/issues/392), [#390](https://github.com/rcrsr/rill/issues/390), [#101](https://github.com/rcrsr/rill/issues/101), [#379](https://github.com/rcrsr/rill/issues/379), [#374](https://github.com/rcrsr/rill/issues/374)) ([#402](https://github.com/rcrsr/rill/pull/402))
- Host functions returning `NaN` or `±Infinity` now halt with a catchable `#INVALID_INPUT` error recoverable by `guard` and `??`, instead of flowing into the runtime.
- Closure-signature literals accept a zero-parameter form (`||:ret`) and per-parameter `^(...)` annotations; `generateManifest` emits every entry in this form and no longer falls back to a placeholder closure body.
- **Postfix bracket-index access:** Bracket-index access `[i]` after a literal or a grouped (parenthesized) expression now works as postfix indexing. ([#408](https://github.com/rcrsr/rill/pull/408))
- **Postfix indexing on more targets:** Indexing `[i]` now works on tuples (`tuple[1,"a"][1]`), on `ordered` values by key and position, and on the result of a bare operator or host-call pipe target (`list[3,1,2] -> sort[0]`). `ordered` values also answer `.field`, `.keys`, `.values`, `.entries`, `.len`, and `.?field` from their entries instead of leaking internal fields, and tuples support `.at(i)`. An existence check (`.?field`) or a `:type` / `:?type` assertion may now follow any postfix operator, so `list[dict[a:1]][0].?a` and `list[1,2,3][0]:number` parse. Indexing an iterator directly (`range(0,5)[2]`) now halts with `RILL-R002` "Cannot index iterator" instead of a misleading "Undefined dict key". ([#403](https://github.com/rcrsr/rill/issues/403), [#404](https://github.com/rcrsr/rill/issues/404), [#405](https://github.com/rcrsr/rill/issues/405), [#406](https://github.com/rcrsr/rill/issues/406), [#407](https://github.com/rcrsr/rill/issues/407)) ([#409](https://github.com/rcrsr/rill/pull/409))
- **Bare `assert` no longer leaks `null`:** A statement-form `assert` that passes with no bound `$` (for example as the last statement of a parameterless closure) now halts `RILL-R005`, the same as bare `pass`, instead of returning a raw JS `null` that then converted, interpolated, and serialized as a value. ([#410](https://github.com/rcrsr/rill/issues/410)) ([#436](https://github.com/rcrsr/rill/pull/436))
- **Recursion is bounded:** Closure invocation now carries a call-depth ceiling, `maxCallDepth` in `RuntimeOptions` (default 1000), alongside the loop and iterator ceilings. Exceeding it halts with a fatal `RILL-R010` instead of exhausting the host heap or stack. Each call level also yields one microtask, so a recursion path with no suspension point between levels can no longer overflow the native stack before the ceiling fires. ([#411](https://github.com/rcrsr/rill/issues/411)) ([#436](https://github.com/rcrsr/rill/pull/436))
- **`break` outside a loop halts:** A `break` inside `fan`, `filter`, `fold`, `sort`, a `retry` body, or at the top level now halts with a fatal `RILL-R002` "break not supported in ..." instead of escaping `execute()` as a raw `BreakSignal`, and `guard` does not recover it. `seq`, `acc`, and `while` still consume `break` as before. ([#412](https://github.com/rcrsr/rill/issues/412)) ([#436](https://github.com/rcrsr/rill/pull/436))
- **`:?any` is true:** The type probe `value:?any` now returns `true` for every value, matching the `:any` assertion. It previously always returned `false`. ([#413](https://github.com/rcrsr/rill/issues/413)) ([#436](https://github.com/rcrsr/rill/pull/436))
- **Branded values no longer fall into the dict path:** Atoms, type values, datetimes, and durations now halt like numbers and bools when used as the receiver of `.keys`, `.values`, `.entries`, or `.first`, or as the input of `seq`, `fan`, `fold`, `filter`, `sort`, `take`, and `skip`, instead of leaking internal fields such as `__rill_atom` or `__rill_datetime`. `ordered` values halt on `.first`. ([#414](https://github.com/rcrsr/rill/issues/414)) ([#436](https://github.com/rcrsr/rill/pull/436))
- **Host-boundary halt and error surfacing:** Halts raised at runtime host boundaries now carry an informative message, a resolvable error ID, and a source location where derivable, instead of escaping as a bare `RuntimeHaltSignal` with the literal message "runtime halt". Synchronous host-function throws and stream `resolve()` results are validated at the boundary instead of leaking raw errors. ([#415](https://github.com/rcrsr/rill/issues/415), [#416](https://github.com/rcrsr/rill/issues/416), [#420](https://github.com/rcrsr/rill/issues/420), [#421](https://github.com/rcrsr/rill/issues/421), [#428](https://github.com/rcrsr/rill/issues/428), [#430](https://github.com/rcrsr/rill/issues/430)) ([#437](https://github.com/rcrsr/rill/pull/437))
- **Host stream consumption:** `take(n)` no longer pulls one chunk past the cap, `seq`/`acc` consume stream and iterator inputs lazily so `break` bounds pulls from an unbounded source, chunk validation now catches `NaN`, `null`, callable, and `undefined` chunk values on stream input to `seq`, `acc`, `fold`, `fan`, `filter`, `take`, and `skip`, and a mid-stream host throw disposes the stream and halts instead of being silently swallowed. ([#417](https://github.com/rcrsr/rill/issues/417), [#418](https://github.com/rcrsr/rill/issues/418), [#419](https://github.com/rcrsr/rill/issues/419), [#440](https://github.com/rcrsr/rill/issues/440)) ([#443](https://github.com/rcrsr/rill/pull/443))
- **Host function typed-key access:** Host functions now read typed dict keys via the new `getTypedKeyEntries` export, and stream pending events carry an explicit discriminator. Integration documentation clarifies named-argument access for typed functions. ([#444](https://github.com/rcrsr/rill/pull/444))
- **Doc and config drift fixes:** Error reference corrected to include RILL-P023, CLI documentation's lint-rule table restored BARE_CALLABLE_BODY and corrected rule count to 42, and vitest.config.ts removed __dirname to suppress Vite configuration warnings. ([#446](https://github.com/rcrsr/rill/pull/446))

## 0.20.0 - 2026-07-30

### Added

- **`SPACING_MEMBER` rule:** New formatting rule (info) in `@rcrsr/rill-language-service` flagging whitespace between a member-access dot and its field name, so `$obj. field` and `$obj .field` now report where nothing reported before. Covers `.` and `.?`, and every `accessChain` field-access kind carrying a source span. A dot opening its own line stays silent, since that is the idiomatic continuation form. This takes the registry from 40 rule codes to 41, and `createDefaultConfig` sets it to `'on'`, so consumers on the default config will see new diagnostics on unchanged source. ([#136](https://github.com/rcrsr/rill/pull/136))
- **Contributor and security documentation:** Added contributor guide, security policy, code of conduct, and PR template documenting threat model and disclosure. ([#130](https://github.com/rcrsr/rill/pull/130))

### Changed

- **`CONDITION_TYPE`, `FOLD_INTERMEDIATES`, `THROWAWAY_CAPTURE` now report:** These three rule codes were registered but inert; `validate` always returned `[]` for them. `CONDITION_TYPE` (warning) now flags a conditional whose condition is a bare non-boolean literal, without performing type inference. `FOLD_INTERMEDIATES` (info) now flags an `acc` consumed only for its final value via `.tail`. `THROWAWAY_CAPTURE` (info) now flags a capture with no references, or one reference in a non-adjacent statement. Because `createDefaultConfig` sets every rule to `'on'`, consumers on the default config will see new diagnostics on unchanged source. ([#111](https://github.com/rcrsr/rill/issues/111)) ([#112](https://github.com/rcrsr/rill/issues/112)) ([#113](https://github.com/rcrsr/rill/issues/113)) ([#125](https://github.com/rcrsr/rill/pull/125))
- **`test:examples` accepts multiple target paths:** A single invocation now validates `docs/` alongside root-level files such as `README.md`, deduping any overlap. `packages/core`'s `test:examples` script covers both. ([#130](https://github.com/rcrsr/rill/pull/130))
- **Workflow-artifact ID references removed from shipped source:** 900 internal planning identifiers (`AC-*`, `EC-*`, `IR-*`, `FR-*`, `NFR-*`, and 16 sibling prefixes) are gone from comments and string literals across 87 files under `packages/*/src`. Each comment keeps the fact it stated and drops the reference to the planning document. For example, `Negative n halts with #INVALID_INPUT (see plan).` becomes `Negative n halts with #INVALID_INPUT.` A new `rill/no-spec-id-reference` rule in `lint-rules/`, scoped to `packages/*/src/**/*.{ts,tsx}` in `.oxlintrc.json`, prevents regression; it scans comments, string literals, template chunks, and JSX text, and is not auto-fixable. The rule cannot reach `.rill` fixtures, since oxlint has no `.rill` parser, so 8 of the 10 fixtures under `packages/fiddle/src/lib/__tests__/fixtures/error-parity/` were scrubbed by hand. rill's own error surface is untouched: `RILL-R010`, `RILL-P007`, `#TYPE_MISMATCH`, and `#INVALID_INPUT` never match. Contributors will see one behavior change: test names under `packages/fiddle/src/**/__tests__` lost their numbered ID prefixes, so a saved `-t` filter matching those names by string needs updating. No runtime behavior, public API, error ID, or error message changed. ([#139](https://github.com/rcrsr/rill/pull/139))

### Removed

- **`Rule.stub` field:** The `stub` field is removed from the exported `Rule` interface. This is a breaking change for consumers setting `stub` on custom rule objects. ([#111](https://github.com/rcrsr/rill/issues/111)) ([#112](https://github.com/rcrsr/rill/issues/112)) ([#113](https://github.com/rcrsr/rill/issues/113)) ([#125](https://github.com/rcrsr/rill/pull/125))

### Fixed

- **Reserved-word member access:** All 12 reserved words (`true`, `false`, `break`, `return`, `yield`, `pass`, `assert`, `error`, `guard`, `retry`, `while`, `do`) now parse as member names after `.` or `.?`, so `$app.error("x")` and `$obj.while` work instead of halting with a message naming a statement the script never used. This includes the four words that also open compound forms, so `$d.retry<10` reads the `retry` member and compares it rather than starting a `retry<...>` block. Bare dict keys are unchanged: `dict[error: 1]` is still invalid and `dict["error": 1]` remains the spelling. ([#136](https://github.com/rcrsr/rill/pull/136))
- **Whitespace-trap documentation:** `docs/llm/anti-patterns.txt` labelled `$obj. field` an error and `$x->.upper` invalid. Both parse and run; only `list [1, 2, 3]` halts. The section now separates the one parse error from the info-level checker diagnostics. ([#136](https://github.com/rcrsr/rill/pull/136))
- **`SPACING_CLOSURE`:** Now reports removable spaces before closure opening pipes; silent where the space is required or idiomatic elsewhere. ([#127](https://github.com/rcrsr/rill/pull/127))
- **Root README examples:** Corrected the type assertion, dispatch table, and conditional examples. Each now parses and invokes its host functions as the surrounding prose describes. ([#130](https://github.com/rcrsr/rill/pull/130))
- **Dict-callable method calls outside pipe-target position:** `$obj.method()` on a dict-held callable raised "Missing argument for parameter ..." when written outside direct pipe-target position, such as inside a ternary branch. The flat host call `method()` and the direct pipe target `-> $obj.method()` already received the piped value; only the bare `$obj.method()` form was broken. The empty-paren call now receives the piped value in every position. Injection applies only when the call takes zero arguments, a pipe value is in scope, and the callable does not declare an empty parameter list. `$obj.method` without parentheses still evaluates to an unapplied callable, so dispatch tables are unaffected. Consumers will see a behavior change: a dict member whose parameters are all optional with defaults now receives the piped value on an empty-paren call. It no longer falls back to its defaults. This matches `-> $obj.method()` in direct pipe position. ([#131](https://github.com/rcrsr/rill/issues/131)) ([#134](https://github.com/rcrsr/rill/pull/134))
- **`$`-binding documentation for conditionals:** The conditional row in `docs/ref-language.md`, `docs/topic-variables.md`, `docs/llm/cheatsheet.txt`, and `docs/ref-llms-full.txt` read `cond ? { }` and described the bound value as the "tested value," which implied block-only binding. Both branches bind `$`, block or bare, to the pipe value in effect when the conditional was entered, not to the condition's result. ([#131](https://github.com/rcrsr/rill/issues/131)) ([#134](https://github.com/rcrsr/rill/pull/134))

## 0.19.6 - 2026-07-16

### Added

- **`@rcrsr/rill-language-service` package debut:** The package ships outline, semantic tokens, formatting, scope, hover, go-to-definition, completion, and a static checker with 37 active rule codes (40 registered, 3 reserved stubs), plus README and LICENSE. ([#109](https://github.com/rcrsr/rill/pull/109)) ([#110](https://github.com/rcrsr/rill/pull/110)) ([#119](https://github.com/rcrsr/rill/pull/119))
- **Rule categories:** Each rule in `RULES` now carries a `category` taxonomy field, enabling consumers to group and filter rules by type. ([#117](https://github.com/rcrsr/rill/pull/117))

### Changed

- **Evaluator internals:** Evaluator refactored internally without any public API changes. ([#115](https://github.com/rcrsr/rill/pull/115))
- **`@rcrsr/rill` peer dependency:** `@rcrsr/rill-language-service` now declares `@rcrsr/rill` as a required peer dependency at `>=0.19.6 <0.20.0`, replacing the previous exact-pinned regular dependency. Hosts must install `@rcrsr/rill` themselves. This guarantees the AST a host parses and the types the service's rules consume come from one shared core copy. ([#120](https://github.com/rcrsr/rill/issues/120)) ([#121](https://github.com/rcrsr/rill/pull/121))

## 0.19.5 - 2026-07-11

### Added

- **AST traversal primitives:** `walkAst` and `nodeAtPosition` give language-service tooling a way to walk parsed scripts and resolve source offsets to nodes, for linters, analyzers, and codegen. ([#107](https://github.com/rcrsr/rill/pull/107))

## 0.19.4 - 2026-07-11

### Added

- **Language-service surface:** Non-throwing parser recovery, field-level source spans, and frozen function/keyword name sets for editor tooling. ([#105](https://github.com/rcrsr/rill/pull/105))

### Changed

- **TypeScript 7 toolchain:** Upgraded to TypeScript 7 and migrated linting from eslint to oxlint and formatting from prettier to oxfmt. ([#102](https://github.com/rcrsr/rill/pull/102))

## 0.19.3 - 2026-05-12

### Added

- **Timeout blocks and fire-and-forget side effects** — `timeout<total:>` and `timeout<idle:>` control per-scope execution limits; `pass<async: true>` defers side effects without blocking the main script
- **Time-domain stream operators** — Five new operators enable asynchronous stream processing: `iterate` creates infinite lazy sequences, `debounce` gates rapid bursts, `throttle` rate-limits emissions, `sample` periodically captures state, and `batch<idle_flush:>` groups items with timeout-based flushing
- **Handler return type in static introspection** — `HandlerMetadataStatic` now carries an optional `returnType` string populated by `introspectHandlerFromAST()` from a closure's `:T` annotation. Parameterized types render with their args (`list(string)`, `dict(key: string, value: number)`), and stream returns render as `stream(<chunk>)` or `stream(<chunk>):<ret>` to match the source grammar. The field is omitted when the closure carries no return annotation

## 0.19.2 - 2026-04-30

### Added

- **Stream slicing and restructuring** — Seven new collection operators (`take`, `skip`, `cycle`, `batch`, `window`, `start_when`, `stop_when`) slice, repeat, and resegment streams with declarative control
- **`pass` body forms** — `pass { body }` runs a body for side effects and propagates the pipe value unchanged; `pass<on_error: #IGNORE> { body }` additionally suppresses catchable halts in the body. Empty `pass<>`, unknown option keys, and any `on_error` value other than `#IGNORE` raise `RILL-P004` at parse time
- **`#IGNORE` atom** — Pre-registered sentinel atom; the only valid value for `pass<on_error: …>`
- **`DictEntryNode.keyForm` AST metadata** — Optional `'identifier' | 'string'` field distinguishes bare-identifier keys (`dict[name: ...]`) from quoted-string keys (`dict["name": ...]`) at the AST level so downstream lint and analysis tools can treat quotes as an intentional escape for foreign API keys; runtime semantics are unchanged and `dict[a: 1]` and `dict["a": 1]` remain equal

### Fixed

- **Documentation alignment** — Reference and topic docs now cover the slicing operators, `pass` body forms, `#IGNORE`, and `DictEntryNode.keyForm`. Corrected the atom-registry export surface in `ref-host-api.md` and `ref-host-api-types.md` (`resolveAtom` and `atomName` are top-level exports; `registerErrorCode` is a method on `ExtensionFactoryCtx`)

## 0.19.1 - 2026-04-28

### Added

- **Pipe operator refinement** — Pipe now places values at explicit `$` positions when present, falling back to auto-prepend for traditional left-to-right flows
- **`sort` built-in for data ordering** — Provides stable ordering for lists and dicts with optional key-extractor closure
- **Tuple lexicographic comparison** — Tuples support comparison operators for ordering tuples by element sequence
- **List `.reverse` method** — Reverses list order for descending-value patterns and collection manipulation

## 0.19.0 - 2026-04-26

### Breaking Changes

- **`retry` syntax now requires `limit:` named argument** — `retry<N>` is a parse error; use `retry<limit: N>`. Likewise `retry<N, on: list[...]>` becomes `retry<limit: N, on: list[...]>`.

- **Collection operators are callables, not keywords** — `each`, `map`, `fold`, `filter` are no longer reserved keywords. Five callable builtins replace them; scripts using the keyword forms must migrate.

  | Old keyword form | New callable form | Behaviour |
  |---|---|---|
  | `list -> each { body }` | `list -> seq({ body })` | Sequential; catches `break`; returns partial list |
  | `list -> map { body }` | `list -> fan({ body }, [concurrency: N])` | Parallel; does not catch `break`; returns all results |
  | `list -> fold(init) { body }` | `list -> fold(init, { body })` | Sequential reduction; returns final accumulator |
  | `list -> filter { body }` | `list -> filter({ body }, [concurrency: N])` | Parallel predicate filter; returns matching elements |
  | `list -> each(init) { body }` | `list -> acc(init, { body })` | Sequential scan; catches `break`; returns intermediate accumulators |

  Host integrators: `EachExprNode`, `MapExprNode`, `FoldExprNode`, `FilterExprNode` are removed from the AST union; `EACH`, `MAP`, `FOLD`, `FILTER` are removed from the token type set; `packages/core/src/parser/parser-collect.ts` is deleted.

- **Loop syntax unified under `while`/`do`** — The `@` loop operator is removed.

  | Old form | New form |
  |---|---|
  | `(cond) @ { body }` | `while (cond) do { body }` |
  | `@ { body } ? (cond)` | `do { body } while (cond)` |
  | `^(limit: N) @ { body }` | `do<limit: N> { body }` |

  RILL-R079 (`@` pre-loop), RILL-R080 (`@` post-loop), and RILL-R081 (`^(limit: N)` outside loop) report the exact source location and required replacement at parse time.

- **Two-type anonymous closure syntax** — `|type1, type2|{ body }` synthesizes `$` (bound to `type1`) and `$@` (bound to `type2`). Used by `fold` and `acc` to receive accumulator and element:

  ```rill
  list -> fold(0, |number, string|{ $ + $@->number })
  ```

- **`:code` primitive renamed to `:atom`** — Scripts using `:code` annotations must migrate to `:atom`. Host API exports renamed: `RillCode` → `RillAtom`, `RillCodeValue` → `RillAtomValue`, `isCode` → `isAtom`. Sidecar field access (`.!code`) is unchanged.

- **Type conversion uses `->`, `:>` removed** — Conversions now use the pipe form (`"42" -> number`, `dict -> ordered(name: string)`). Type values bound to variables work with pipes: `number => $t; "42" -> $t`.

- **Halt errors surface as `RuntimeHaltSignal` only** — Code catching `AbortError` or `AutoExceptionError` must migrate to `instanceof RuntimeHaltSignal` with `getStatus()` or `atomName()` for differentiation.

- **`ExtensionFactory<TConfig>` takes a context parameter** — Signature changes from `(config) => ExtensionFactoryResult` to `(config, ctx: ExtensionFactoryCtx) => ExtensionFactoryResult`. Factories that don't use `ctx` must still accept the parameter.

  ```typescript
  const factory: ExtensionFactory<MyConfig> = (config, ctx) => {
    const client = createClient(config, { signal: ctx.signal });
    return {
      value: buildValue(client),
      dispose: () => client.close(),
    };
  };
  ```

### Added

- **`:atom` literal syntax (`#NAME`)** — Uppercase-named atoms produce `:atom` values directly in source (`#NOT_FOUND`, `#TIMEOUT`). Composes with `guard`, `retry`, and `.!`.
- **`guard { body }`** — Catches operational halts inside `body`, substituting an invalid value with a `guard-caught` trace frame. Does not catch `error "..."` or `assert`.
- **`retry<limit: N> { body }`** — Executes `body` up to N times, retrying on operational halt. Returns the first success or an invalid value with N `guard-caught` frames when exhausted.
- **Status probe operator `.!`** — `.!` returns `false` for valid values and `true` for invalid values without halting. `.!code` reads the atom code from the status sidecar (e.g., `#TIMEOUT`, `#ok`). See [Error Handling](docs/topic-error-handling.md).
- **Presence check operator `.?field`** — `$x.?field` returns `true` if the field exists, `false` otherwise, without halting. Composes with `??` for fallback values.
- **Three new generic atoms pre-registered in core** — `#FORBIDDEN` (HTTP 403, OAuth scope mismatch, content-filter block; distinct from `#AUTH`), `#QUOTA_EXCEEDED` (account-level resource exhaustion; distinct from `#RATE_LIMIT`), and `#PROTOCOL` (response shape violates documented contract; distinct from `#UNAVAILABLE`). Available without explicit `ctx.registerErrorCode` registration; host scripts match via filtered guard (`guard<on: list[#FORBIDDEN]> { ... }`) or by branching on `$result.!code`.
- **Host API: error and lifecycle hooks**
  - `ctx.invalidate(error, meta)` — wraps a thrown JavaScript value as a rill invalid carrying an atom code and metadata
  - `ctx.catch<T>(thunk, detector)` — runs `thunk`, mapping any throw via `detector` to a `RillValue` invalid; unmapped throws produce `#R999` with `raw.original`
  - `ctx.registerErrorCode(name, kind)` on `ExtensionFactoryCtx` — registers atoms at factory-init time; throws on duplicate-with-different-kind or regex failure
  - `ctx.signal` — `AbortSignal | undefined` on `RuntimeContext` (threaded from `runOptions`); non-optional on `ExtensionFactoryCtx`, scoped to the extension's lifetime
  - `ExtensionFactoryCtx` type — exported from `@rcrsr/rill`, provides `registerErrorCode` and `signal`
  - `dispose()` — optional cleanup function returned in `ExtensionFactoryResult`, invoked when the runtime tears down the extension
- **`ControlSignal` base class** — Break/return/yield signals share a base distinct from halt errors, so host catches can differentiate via `instanceof`.

### Changed

- **`RuntimeContext` partitioned into six facade interfaces** — Host functions can type-narrow to the slice they need (scope, dispatch, lifecycle, control flow, resolver, metadata) instead of accepting the full context.
- **Cross-mixin evaluator dispatch is typed** — Mixins call peers through a generated `EvaluatorInterface`, eliminating `(this as any).method(...)` at hot paths.
- **`parser-expr.ts` precedence helpers extracted** — Five precedence functions share a `parseBinaryExprChain(nextParser, opTokens, opMap)` helper; collection/closure-start detection moved to dispatch tables.
- **Error registry has a single source of truth** — `ERROR_IDS` (hyphen form) and `ERROR_ATOMS` (underscore atom form) replace ~559 inline magic-string error-id literals across the runtime; `BinaryOp` characters lift to `BINARY_OPS`.
- **`error "..."` preserves interpolated content** — Wrap trace frames now carry the evaluated message string at runtime.

## 0.18.6 - 2026-04-17

### Added

- **Host context bag** — `hostContext: Record<string, unknown>` on `RuntimeOptions` and `RuntimeContext` allows hosts to pass arbitrary values (functions, objects) to extensions at call time
- **Parser primitives exposed** — `parseTypeRef`, `createParserState`, and `ParserState` re-exported from `@rcrsr/rill` top-level for host-side type-ref parsing

### Fixed

- **Datetime and duration parameter matching** — `structureMatches` now handles `{ kind: 'datetime' }` and `{ kind: 'duration' }` type descriptors. Previously both fell through to `return false`, causing host-declared datetime/duration params (e.g. in `@rcrsr/rill-ext-datetime`) to always fail with the paradoxical "expects datetime, got datetime" error

## 0.18.5 - 2026-04-06

### Added

- **Static handler introspection** — `introspectHandlerFromAST()` extracts handler parameter metadata (names, types, defaults, descriptions) from a parsed AST without executing the script
- **Multi-line string highlighting** — Triple-quoted `"""` strings highlight correctly across line boundaries in the fiddle editor
- **Type name highlighting** — Built-in type names (`string`, `number`, `bool`, `closure`, `list`, `dict`, `tuple`, `ordered`, `vector`, `any`, `type`, `iterator`, `stream`, `datetime`, `duration`) render as purple (#a78bfa) instead of variable blue
- **String interpolation sub-highlighting** — Expressions inside `{...}` within strings get syntax-colored tokens (variables, operators, numbers) instead of flat green
- **Method name highlighting** — Identifiers after `.` and `.?` render as purple (#a78bfa) via new `METHOD_NAME` token type and `functionName` highlight category

## 0.18.4 - 2026-04-05

### Removed

- **CLI and config packages** — `@rcrsr/rill-cli` and `@rcrsr/rill-config` moved to [rill-cli](https://github.com/rcrsr/rill-cli) and [rill-config](https://github.com/rcrsr/rill-config)
- **Extension contract types** — `KvExtensionContract` and `FsExtensionContract` removed from `@rcrsr/rill`. Import from `@rcrsr/rill-ext-kv` and `@rcrsr/rill-ext-fs` instead

### Changed

- **TypeScript 6** — Upgraded from 5.9.3 to 6.0.2. Added explicit `"types": ["node"]` to `tsconfig.base.json` (TS6 no longer auto-includes `@types/*` packages)
- **Vite 8** — Upgraded from 7.3.1 to 8.0.3. Converted `manualChunks` from object to function syntax for Rolldown compatibility
- **@vitejs/plugin-react 6** — Upgraded from 5.1.4 to 6.0.1
- **vitest 4.1** — Upgraded from 4.0.18 to 4.1.2 (with matching @vitest/coverage-v8)
- **eslint 10.2** — Upgraded from 10.0.2 to 10.2.0 (with @typescript-eslint 8.58.0)
- **CodeMirror packages** — @codemirror/state 6.6.0, @codemirror/view 6.41.0, commands 6.10.3, language 6.12.3
- **Tailwind CSS 4.2.2** — Upgraded tailwindcss and @tailwindcss/vite from 4.2.1
- **Patch updates** — @types/node 25.5.2, happy-dom 20.8.9, yaml 2.8.3

## 0.18.3 - 2026-04-04

### Added

- **Dict field annotations** — Type constructor fields in dict, ordered, and tuple declarations support inline `^()` annotations for field-level metadata without external mappings

### Removed

- **Bundled extensions** — `fs`, `fetch`, `exec`, `kv`, and `crypto` extensions removed from `@rcrsr/rill` sub-path exports. Install from [rill-ext](https://github.com/rcrsr/rill-ext) packages instead


## 0.18.2 - 2026-04-04

### Added

- **Datetime and duration types** — `datetime` and `duration` types enable time-aware programming with constructors, arithmetic, comparison operators, and properties. `now()` returns current UTC time. Set `nowMs` in context for deterministic testing, and `timezone` for local-time properties

### Fixed

- **rill-run: handler mode drops positional args** — Handler mode set args as pipeValue but passed empty positional args to `invokeCallable`. Closures with explicit params nullify pipeValue, causing RILL-R044. Args now map to positional params in order, preserving optional param defaults
- **rill-check: CLOSURE_BARE_DOLLAR false positive on nested pipe scopes** — The rule flagged `$` references inside `filter`, `map`, `each` blocks and nested closures within stored closures. Now tracks scope depth across all pipe-rebinding node types

## 0.18.1 - 2026-04-03

### Fixed

- **Config: resolve locally installed extensions** — `resolveSpecifier` now uses `createRequire` from `node:module` to resolve bare npm specifiers from the project directory. Global rill-cli installations can find extension packages in the project's `node_modules/`
- **Container string quoting** — String values nested in dict, list, tuple, and ordered containers display with quotes for unambiguous output
- **Landing page extension links** — Vendor extension chips link to the rill-ext repository
- **rill-check: SPACING_BRACES false positive on closures with return type annotations** — Closure nodes with `:type` annotations extend `span.end` past `}`. The rule now uses `body.span.end` for closures to find the actual brace position
- **rill-check: CLOSURE_LATE_BINDING false positive on named parameter each loops** — The rule counted the body closure itself as a nested closure creation. Now unwraps `|param| { ... }` to check only the inner block
- **rill-check: PREFER_MAP false positive on each loops with side effects** — The rule suggested `map` for all `each` without accumulators. Now detects host calls (`log`) and closure calls (`$fn()`) as side effects
- **rill-run: handler mode drops non-string results** — Handler mode only printed strings, silently dropping dicts, lists, and numbers. Now uses `formatOutput` for consistent output across handler and module modes

## 0.18.0 - 2026-03-17

### Added

- **Stream collection type** — Streams enable lazy, producer-based collections that yield values on demand. Supports standard collection operators (`each`, `map`, `filter`, `fold`) and full type reflection
- **Closure parameter defaults** — Closure annotation parameters can now specify literal default values, allowing callers to omit arguments

### Changed

- **fs extension: mount-prefixed paths** — All fs functions use a single `/mount/path` argument instead of separate `mount` and `path` parameters. Paths start with `/` followed by the mount name (e.g., `fs.read("/workspace/file.txt")`)
- **fs extension: typed return values** — `stat` returns `dict{name, type, size, created, modified}`, `list` returns `list[dict{name, type, size}]`, `find` returns `list[string]`
- **Standardized runtime error codes** — All runtime errors now use typed error codes (RILL-R064-R077) instead of raw exception messages

### Removed

- **`RillType`** — Use `TypeStructure` instead
- **`formatStructuralType`** — Use `formatStructure` instead
- **`inferStructuralType`** — Use `inferStructure` instead
- **`structuralTypeEquals`** — Use `structureEquals` instead
- **`structuralTypeMatches`** — Use `structureMatches` instead
- **`isRillIterator`** — Use `isIterator` instead
- **`rillTypeToTypeValue`** — Use `structureToTypeValue` instead

See the [0.18.0 migration guide](docs/ref-host-api-types.md#migration-0180-renamed-exports) for the full symbol mapping table and update instructions.

## 0.17.0 - 2026-03-16

### Breaking Changes

- **Core type API renamed** — `RillType` → `TypeStructure`, discriminator `.type` → `.kind`. 9 functions renamed: `inferStructure`, `structureToTypeValue`, `formatStructure`, `structureEquals`, `structureMatches`, `isIterator`, `serializeValue`, `copyValue`. `RillStructuralType` alias removed
- **`buildTypeMethodDicts` and `VALID_TYPE_NAMES` removed from public API** — Internal helpers no longer exported
- **`true > false` raises RILL-R002** — Boolean ordering now errors instead of coercing
- **`LlmExtensionContract` and `VectorExtensionContract` removed** — Vendor-specific contracts removed from core exports. Extensions mount arbitrary value structures
- **`bindings` field removed from config** — `ExtensionsBlock.bindings` and `ContextBlock.bindings` config fields removed
- **`module:ext` and `module:context` no longer built-in** — Module resolver uses folder aliasing with no defaults. Configure `"modules": { "bindings": "./bindings" }` and use `use<module:bindings.ext>`
- **`--create-bindings` takes optional `[dir]`** — Changed from boolean flag to optional string. Defaults to `./bindings` relative to config file directory
- **`buildResolvers` signature changed** — `extensionBindings` and `contextBindings` parameters removed
- **`runScript` and `buildModuleResolver` signatures changed** — `bindingsSrc` and `extTree` parameters removed from CLI runner functions

### Added

- **`TypeDefinition` and `TypeProtocol` type exports** — New types for host type definitions and operation registration
- **`TypeStructure` catch-all variant** — `{ kind: string; data?: unknown }` for forward compatibility
- **`deserializeValue` function** — Typed deserialization of serialized rill values
- **Module folder aliasing** — `modules` config maps aliases to directories. `module:alias.sub.path` resolves to `{dir}/sub/path.rill`

### Changed

- **Type dispatch via registration protocol** — Type operations use a registration-based protocol system
- **Extension factories mount arbitrary values** — Extensions mount dicts, scalars, and lists instead of only flat function maps

## 0.16.0 - 2026-03-14

### Added

- **Uniform value types for `dict`, `ordered`, and `tuple`** — `dict(T)`, `ordered(T)`, and `tuple(T)` constrain all values to a single type; `tuple(T)` single-arg syntax is now a breaking change from 1-element structural form
- **List literal type inference** — List literals with same-compound-type elements now infer the bare compound type instead of throwing an error
- **`commonType` function export** — New function exported from `@rcrsr/rill` for host applications to compute common types across values
- **`RillFieldDef` type export** — Unified field definition type exported from `@rcrsr/rill` for dict, tuple, ordered, and closure types. Replaces `RillFieldType`
- **`hasCollectionFields` and `emptyForType` utilities** — Internal helpers for detecting collection types with defined fields and creating empty collection seeds

### Changed (Breaking)

- **`tuple(T)` single-arg form repurposed** — `tuple(T)` with a single positional argument now defines a uniform value type (all entries match T), not a 1-element structural tuple. Use `tuple(T1, T2)` with 2+ positional arguments for structural tuples with specific element types.
- **`RillType` union members** — Dict, tuple, ordered, and closure field shapes now use `RillFieldDef` instead of positional tuples and `RillFieldType`. Extensions reading type structure must update
- **`RillFieldDescriptor.fieldType`** — Property type changed from `RillFieldType` to `RillFieldDef`
- **`paramToTypeTuple` renamed to `paramToFieldDef`** — Returns a `RillFieldDef` object instead of a positional tuple. Callers must update function name and destructuring

### Removed (Breaking)

- **`RillFieldType` type alias** — Removed from public exports. Use `RillFieldDef` instead
- **`isFieldTypeWithDefault` guard function** — Removed from public exports. Use `field.defaultValue !== undefined` instead

### Changed

- **Type constructor argument defaults** — Type constructor arguments now support default values from all parsing contexts, enabling defaults in annotation and expression positions

### Fixed

- **Nested default synthesis for collection-typed fields** — Missing fields whose type is a collection with all-defaulted children are synthesized by seeding an empty collection and hydrating. `dict[a: 1] -> :>dict(a: number, b: dict(c: number = 5))` produces `{a: 1, b: {c: 5}}`
- **Explicit collection defaults hydrated through nested type** — Default values that are themselves collections now pass through nested hydration. `dict(x: number = 42) = [:]` fills `x: 42` instead of returning an empty dict
- **`.^input` returns type token** — `$fn.^input` now returns a `RillTypeValue` with `typeName: 'ordered'` and the parameter types in `structure.fields`, matching `.^output` behavior. `log` prints `ordered(x: number, y: number)` instead of the internal `RillOrdered` representation
- **Nested hydration in `:>ordered()` conversion** — `dict :>ordered(sig)` now hydrates nested dict and ordered fields with defaults, matching existing `dict :>dict(sig)` behavior
- **Ordered input for sig'd conversions** — `ordered :>dict(sig)` and `ordered :>ordered(sig)` now accepted; RILL-R044 errors report correct source type
- **Tuple `:` assertion accepts trailing defaulted fields** — Tuple type assertion now accepts values that omit trailing fields when those fields have defaults. Previously rejected valid inputs
- **`ordered()` error message in `resolveTypeRef`** — Error message now correctly names `ordered()` instead of `dict()`
- **Tuple parameter defaults hydrated before host invocation** — Tuple parameters with default values are hydrated before the host function is called, matching dict and ordered behavior
- **Nested tuple defaults hydrated in `:>` conversion** — Nested tuple field defaults are hydrated during `:>` conversion, matching nested dict field behavior

## 0.15.0 - 2026-03-13

### Breaking Changes

- **`RillType` shape change** — Dict fields use `RillFieldType` (type + optional default). Tuple elements, ordered fields, and closure params gain optional third default element. Extensions reading these fields must update.
- **`.^input` return value** — Returns `RillOrdered` directly instead of a structural type descriptor
- **`:>` conversion errors** — Missing required fields now throw `RILL-R044` instead of `RILL-R036`

### Added

- **Structural type default values** — Dict, ordered, and tuple types support per-field defaults with `= literal` syntax. The `:>` operator auto-hydrates missing fields
- **`RillFieldType` export** — Type and `isFieldTypeWithDefault` guard exported from `@rcrsr/rill` for extension use
- **Typed CLI arg parsing** — `--create-bindings` uses handler param types for correct boolean flag handling

### Changed

- **`.^input` reflection** — Returns a `RillOrdered` value directly for all callable kinds, simplifying type introspection

## 0.14.0 - 2026-03-12

### Breaking Changes

- **`RillFunction` interface change** — `description?: string` replaced by `annotations?: Record<string, RillValue>`. `returnType` changed from optional `RillType` to required `RillTypeValue`. Extension authors must update all `RillFunction` implementations. See migration guide in `docs/integration-extensions.md`.
- **Removed types** — `RillCallableSignature`, `RillFunctionSignature`, and `RillMethodSignature` removed from public exports. Use `RillFunction` and the unified callable reflection API instead.
- **Removed `basePath` from module resolver config** — Module paths must be absolute. Callers resolve paths relative to config directory before passing them in.

### Changed

- **Unified callable representations** — Callable signatures now use a single `CallableBase` interface for all callable kinds instead of separate hierarchies. Reflection operators work consistently across closures, application callables, and runtime functions
- **Module paths resolve relative to config directory** — `moduleResolver` no longer accepts `basePath`. The CLI and `rill-config` resolve paths against `configDir` before passing absolute paths to the resolver.

### Added

- **Unified callable reflection** — `.^description`, `.^input`, and `.^output` now work on all callable kinds: script closures, application callables, and runtime functions. Reflection is consistent regardless of how a callable was created.
- **Type method dicts** — Built-in methods now stored in per-type `typeMethodDicts` on `RuntimeContext`. Host applications can inspect or override type-specific methods at runtime.
- **Cross-module error reporting** — Runtime errors from `use<module:...>` imports include `sourceId` and source text for snippet rendering. Call stack frames carry `sourceId` for cross-module tracing.
- **Error formatter exports** — `formatRillError` and `formatRillErrorJson` exported from `@rcrsr/rill`. CLI error formatting moved to core.
- **Fiddle call stack display** — Error output in the playground shows call stack frames with source snippets and caret indicators.
- **`sourceId` and `sourceText` on RuntimeContext** — Child contexts track their originating source file for cross-module error attribution.

## 0.13.3 - 2026-03-11

### Changed

- **`rill-run` uses config `main` field** — Removed `.rill` file positional argument. Script path comes from `main` in `rill-config.json`. Optional positional arg specifies a root directory containing the config.
- **Independent package versioning** — Packages share `major.minor` but increment patch independently. `sync-versions` syncs major.minor only. `check-versions` validates major.minor alignment.

## 0.13.2 - 2026-03-11

### Changed

- **Dict keys take priority over built-in methods** — Method resolution checks dict properties before built-in methods. A dict with key `model` returns the dict value instead of invoking the vector built-in.

### Fixed

- **`pretest` regenerates `version-data.ts`** — Running `pnpm test` without a prior build no longer fails version tests due to stale generated version data.

## 0.13.1 - 2026-03-11

### Changed

- **`ExtensionResult` is now an interface** — Replaces type intersection with interface and index signature for TS 5.x compatibility. Explicit properties (`dispose`, `suspend`, `restore`) can differ from the index signature type.
- **`ExtensionFactory` allows async return** — Return type widened to `ExtensionResult | Promise<ExtensionResult>` for async extension initialization (MCP transport connect).

### Fixed

- **`prefixFunctions` preserves `suspend` and `restore` hooks** — Lifecycle hooks are skipped during namespace prefixing and preserved on the result, matching existing `dispose` handling.

## 0.13.0 - 2026-03-11

### Changed

- **Remove `namespace` from `ExtensionManifest`** — Mount path in `rill-config.json` determines the namespace prefix. Extensions no longer declare a namespace constraint.
- **Widen `ExtensionManifest.factory` to `ExtensionFactory<any>`** — Typed factories no longer require casting through `unknown`.
- **Simplify `detectNamespaceCollisions`** — Accepts only `ResolvedMount[]`. Checks mount path conflicts (exact match and prefix overlap) without manifest introspection.
- **Remove `NamespaceMismatchError`** — No longer thrown. Mount path validation against manifest namespace is removed.

### Fixed

- **Include `rill-config` in CI publish workflow** — `packages/rill-config` was built and tested but not published to npm.
- **Move `@rcrsr/rill` to `peerDependencies` in `rill-config`** — All imports are type-only. Prevents duplicate copies in consumers.
- **Add `rill-config` to version sync and check scripts** — `sync-versions.sh`, `check-versions.sh`, and `release.yml` now cover all 3 publishable packages.
- **Skip empty context bindings file** — `--create-bindings` no longer writes an empty dict file when no `context` block exists in `rill-config.json`.

### Added

- **`rill-config` README** — Package README with API reference, error classes, and documentation links.

## 0.12.0 - 2026-03-11

### Added

- **`@rcrsr/rill-config` package** — Standalone package for loading and validating `rill.config.ts` files. Manages extension bindings, provides the `context:` resolver, and enables Fiddle context value support
- **`rill-run` CLI** — Config-driven script runner that loads `rill.config.ts`, mounts extensions, resolves environment variables, and executes rill scripts

### Changed

- **Extension manifest export convention** — Bundled extensions and loader now use camelCase `extensionManifest` export instead of PascalCase `ExtensionManifest`, aligning const exports with TypeScript naming conventions
- **Binding helpers consolidated** — `buildExtensionBindings` in `@rcrsr/rill-config` now accepts optional `basePath` parameter; duplicated helpers removed from CLI runner (~60 lines)

### Fixed

- **Closure signature annotations on `use<>`** — `use<scheme:fn>:|param: type, ...|` parses and records parameter signatures on the AST node (no runtime behavior change)
- **Module resolution error sourceId** — Errors thrown from `use<>` module resolution now include `sourceId` for accurate error location reporting

## 0.11.0 - 2026-03-10

### Added

- **`use<>` construct for module loading** — Load extensions and modules via `use<scheme:resource>` expressions with pluggable resolvers. Built-in resolvers include module, extension, and custom schemes
- **Union type syntax** — Union types (`string|number`) work in variable captures, destructuring patterns, existence checks, closure parameters, and type assertions. Parameterized types (`list(T)`, `dict(k: T)`) now work in the same positions

### Changed

- **Host function type system modernized** — New `RillFunction`, `RillParam`, and `RillType` APIs replace legacy `HostFunctionDefinition`, `HostFunctionParam`, and `CallableParam` across all host API, extensions, and CLI tooling
- **Function manifest export** — `generateManifest()` exports complete function metadata for host applications, extensions, and CLI help systems
- **Conversion operator expansion** — `:>` operator now covers all type routes (string, number, boolean, list, dict, tuple, ordered). Removed `.str` and `.num` methods. `:>number` throws on non-numeric strings

## 0.10.0 - 2026-03-07

### Breaking Changes

- **`NativeResult` field renames** — Three fields renamed on the object returned by `toNative()`:
  - `kind` → `rillTypeName`
  - `typeSig` → `rillTypeSignature`
  - `native` → `value`

  TypeScript consumers see compile errors at affected field accesses. JavaScript consumers receive `undefined` at runtime without compile errors. **Migration:** rename all field accesses at `toNative()` call sites.

- **`NativeResult.value` always populated** — `value` (formerly `native`) is no longer `NativeValue | null`. Non-native types that previously produced `null` now produce descriptor objects:
  - Closure: `{ signature: string }`
  - Vector: `{ model: string, dimensions: number }`
  - Type value: `{ name: string, signature: string }`
  - Iterator: `{ done: boolean }`

  **Migration:** remove null guards on `toNative()` results. Code that branches on `result.native == null` (or the renamed `result.value == null`) must be updated.

- **`.^name` on type values raises RILL-R008** — Annotation access (`.^name`) on type values is no longer supported. Previously `.^type.^name` returned the type name string. It now raises RILL-R008 ("Annotation access not supported on type values"). **Migration:** replace `.^type.^name` with `.^type.name` (dot notation).

### Added

- **Anonymous typed closure parameters** — Use `|type|{ body }` syntax for type-safe pipe stages without named parameters. Type is validated on piped input with full reflection parity
- **Parameterized type annotations** — Type assertions accept parameterized forms (`list(string)`, `dict(name: string, age: number)`, `tuple(number, string)`) in closure parameters, return assertions, type checks, and conversion operators
- **`iterator` added to `RillTypeName`** — `"iterator"` is now the 12th member of the `RillTypeName` union type exported from `@rcrsr/rill`
- **Type value dot-notation properties** — Type values support `.name` (returns the type name string) and `.signature` (returns the full type signature string) via dot notation
- **RILL-R043** — New runtime error raised when a closure body or top-level script produces no value (non-producing body)

### Changed

- **Structural type discriminator** — Type inspection returns flat `type` field for all runtime values. Direct shape access replaces previous wrapper variants

## 0.9.0 - 2026-03-06

### Restructure

- **Monorepo split** — Extensions (14 packages) extracted to [rill-ext](https://github.com/rcrsr/rill-ext). Agent framework (8 packages) extracted to [rill-agent](https://github.com/rcrsr/rill-agent). Core repo retains `@rcrsr/rill`, `@rcrsr/rill-cli`, fiddle, and website

### Language

#### Added

- **Structural type identity** — `^type` returns precise structural types for lists, dicts, tuples, ordered dicts, and closures. Type constructors `list()`, `dict()`, `tuple()`, `ordered()`, and closure signatures `|p: T| -> R` work in `:?` type checks
- **Return type assertions for closures** — `{ body }:string` asserts return values on every call. Declared return type accessible via `$fn.^output`
- **Type values** — `type` is a first-class runtime type. Variables accepted in all type positions: closure params, capture bindings, and assertions
- **Whitespace continuations** — Split long expressions across lines at operators, closures, access chains, type assertions, and spread elements

#### Changed

- **Native return values** — `ExecutionResult.result` returns host-native JS values (string, number, boolean, null, arrays, plain objects) instead of internal wrappers. `onLog` callback receives formatted strings
- **Dict-form tools for tool_loop** — Tools declared as plain dicts instead of `tool()` calls. Script tools use annotated closures; host functions use bare `ns::name` references
- **Annotation system overhaul** — Annotations precede params (`|^("desc") name: type|`), loops accept `^(limit: N)`, `vector`/`any` types added
- **Explicit literal syntax** — Keyword prefixes replace ambiguous brackets: `list[`, `dict[` replace bare `[`, `tuple[`, `ordered[` replace `*[`, `destruct<` replaces `*<`, `slice<` replaces `/<`, `chain()` replaces `@[`/`@$`. New `:>` convert operator for type conversions
- **Explicit spread call syntax** — Function calls now require opt-in spreading via `...` operator for tuples, dicts, and ordered values, replacing implicit auto-spread

#### Fixed

- **Variable method calls returned null** — `$var.len`, `$var.trim` now resolve correctly
- **LSP column numbers** — Error output uses 0-based columns for LSP compatibility
- **Multi-line function calls** — Newlines allowed after `(`, after `,`, and before `)` in all call forms

### Dependencies

- **Node 22** required (updated from Node 20)
- **eslint** 9.39.2 → 10.0.2, **tailwindcss** 4.1.18 → 4.2.1

## 0.8.6 - 2026-02-15

### Added

- **MCP Server Mapper Extension** — `@rcrsr/rill-ext-mcp` maps MCP server capabilities to rill host functions via `createMcpExtension()`. Supports stdio and HTTP transports. Tools, resources, and prompts auto-map to callable functions with introspection (`list_tools`, `list_resources`, `list_prompts`). Includes lifecycle events, capability filtering, and multi-server composition via `hoistExtension`

- **Backend-swappable kv and fs extensions** — Mount-based architecture for kv (3 new functions: `merge`, `get_or`, `mounts`) with access mode enforcement. Three new backend packages: `rill-ext-storage-sqlite` (better-sqlite3, WAL mode), `rill-ext-storage-redis` (ioredis, atomic merge), `rill-ext-storage-s3` (AWS S3-compatible). Contract types (`KvExtensionContract`, `FsExtensionContract`) exported from core for compile-time verification

- **Extension documentation** — Dedicated doc pages for mcp, kv-sqlite, kv-redis, and fs-s3 extensions (previously inline in bundled-extensions.md or undocumented)

### Changed

- **Extension package folder naming** — Added category prefixes to extension directories: `llm-` (anthropic, openai, gemini), `vectordb-` (chroma, pinecone, qdrant). Existing `kv-`, `fs-` prefixed packages unchanged. NPM package names unchanged

- **Extension doc file naming** — Renamed extension docs to match folder prefixes: `extension-llm-anthropic.md`, `extension-vectordb-chroma.md`, etc. Updated bundled-extensions.md table, sync-docs.sh mappings, and cross-references

### Fixed

- **ext-llm-shared build failure** — Added default case to `jsonSchemaType` switch in `tool-loop.ts` to fix TS2454 uninitialized variable error (BUG-1)

## 0.8.5 - 2026-02-12

### Fixed

- **Fetch extension URL path concatenation** — `buildUrl()` dropped the base URL path when endpoint paths started with `/` (e.g. `new URL('/top-headlines', 'https://newsapi.org/v2')` resolved to `https://newsapi.org/top-headlines`). Replaced `new URL(path, baseUrl)` with explicit path join that preserves the base path component

- **Scaffolder run.ts agent path** — Generated `run.ts` read `'agent.rill'` from project root but the scaffolder places the file at `src/agent.rill`. Changed to `readFile('src/agent.rill')`

### Changed

- **Agent instructions entry-point detection** — `docs/guide-make.md` adds a decision table for 4 entry scenarios (goal statement, pre-scaffolded project, credentials only, existing bug) so agents determine the correct starting phase

- **Agent instructions review gate** — `docs/guide-make.md` §4.4 requires showing the user final `agent.rill` and `host.ts` edits with explicit approval before first execution

- **Agent instructions debugging guidance** — New §4.6 with error classification table, rules against hand-editing generated files as workarounds, and file path troubleshooting

- **Agent instructions operator precedence** — Syntax Quick Reference documents that `??` consumes the full pipe chain as its default value. Shows 3 safe patterns for optional dict fields and a precedence table for `??`, `=>`, `?`/`!`, `.?`

- **Agent instructions extension return types** — Extension Function Reference expanded with return types, data shapes, and usage examples for all 7 extensions (LLM, vector DB, fs, fetch, exec, kv, crypto). Agents no longer need to search source code for response shapes

## 0.8.4 - 2026-02-12

### Changed

- **Extension bundle generation** — 6 extension packages (anthropic, chroma, gemini, openai, pinecone, qdrant) now use tsup + dts-bundle-generator instead of plain `tsc --build`. Shared libraries (`rill-ext-llm-shared`, `rill-ext-vector-shared`) inlined into output, reducing consumer dependency count

- **Extension build config strictness** — `tsconfig.build.json` for all 6 bundled extensions includes `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, and `verbatimModuleSyntax`, matching `tsconfig.base.json`

## 0.8.3 - 2026-02-11

### Fixed

- **create-agent npx symlink resolution** — `npx @rcrsr/rill-create-agent` produced zero output because the entry point guard compared symlink path against real path. Uses `realpathSync` on both paths before comparison

### Removed

- **create-agent interactive mode** — Removed `@inquirer/prompts` dependency and interactive prompt flow. All inputs must be provided via CLI flags (`--extensions` or `--preset` required). LLM callers gather and provide all values

### Changed

- **Agent instructions data gathering** — `docs/guide-make.md` Phase 2.3 restructured from passive "determine configuration" to explicit per-extension interview checklist. Phase 3.3 collects project name, package manager, and description before scaffold command

## 0.8.2 - 2026-02-11

### Fixed

- **create-agent CLI entry point** — `npx @rcrsr/rill-create-agent` exited silently without scaffolding. The `import.meta.url` guard used string concatenation instead of `fileURLToPath()`, causing path mismatch when invoked via npx symlinks

- **create-agent package name** — Published as `@rcrsr/rill-create-agent`; scaffold docs and tests referenced the unscoped `rill-create-agent`

- **Agent instructions cwd guidance** — `docs/guide-make.md` scaffold command now uses scoped package name and instructs agents to run from the project parent directory

- **Flaky retry backoff test** — Added 2ms timer jitter tolerance to exponential backoff assertions in `fetch-request.test.ts`

## 0.8.1 - 2026-02-11

### Added

- **Core bundled extensions** — `fs`, `fetch`, `exec`, `kv`, and `crypto` shipped as sub-path exports of `@rcrsr/rill` (e.g. `@rcrsr/rill/ext/fs`). Zero third-party dependencies; Node built-ins only. Each extension provides introspection and proper disposal. Sub-path isolation preserves browser compatibility of the main entry point

- **rill-create-agent scaffolding CLI** — `npx rill-create-agent` generates production-ready rill agent projects with extension hoisting, starter patterns (minimal, RAG, chatbot), and TypeScript toolchain. Also available as `/rill-create-agent` skill in Claude Code

### Changed

- **Release uses pnpm publish** — Workflow and `release.sh` use `pnpm publish` instead of `npm publish`, resolving `workspace:` protocol references at publish time

- **pnpm updated to 10.29.2** — `packageManager` field bumped from 10.10.0

- **rill-create-agent added to release pipeline** — `packages/create-agent` included in publish loop and git tag creation

## 0.8.0 - 2026-02-10

### Added

- **Extension hoisting API** — `hoistExtension(namespace, extension)` separates dispose handlers from functions for safe `createRuntimeContext` usage. Returns `{ functions, dispose }` structure eliminating manual dispose stripping across 4 test hosts. Added error contracts for namespace validation (regex `/^[a-zA-Z0-9_-]+$/`), null checks, and object validation. Includes 17 test cases covering success, error, and boundary conditions

- **Widened `emitExtensionEvent` type signature** — Now accepts `RuntimeContextLike` instead of `RuntimeContext`, eliminating 92 unsafe type casts across 7 extension packages. Non-breaking change preserving all existing extension code

- **Native vector type** — New primitive type for semantic operations. Methods: `.similarity()`, `.dot()`, `.distance()`, `.norm()`, `.normalize()`

- **Vector database extensions** — `@rcrsr/rill-ext-qdrant`, `@rcrsr/rill-ext-pinecone`, `@rcrsr/rill-ext-chroma`. Each provides 11 functions (`upsert`, `search`, `get`, `delete`, `count`, `create_collection`, etc.) with identical signatures. Swap providers by changing the namespace prefix (`qdrant::search` vs `chroma::search`)

- **LLM provider extensions** — `@rcrsr/rill-ext-anthropic`, `@rcrsr/rill-ext-openai`, `@rcrsr/rill-ext-gemini`. Each provides `message()`, `messages()`, `embed()`, `embed_batch()`, and `tool_loop()` with telemetry events

- **Tool descriptor builder** — `tool()` built-in creates tool definitions from closures or host functions for LLM consumption

- **Version sync tooling** — `scripts/sync-versions.sh` propagates root version to all workspace packages. `scripts/check-versions.sh` validates consistency. Release workflow and `release.sh` discover publishable packages dynamically

### Changed

- **Core types module split** — `types.ts` split into 7 focused modules. Public API unchanged; `types.ts` re-exports all symbols for backward compatibility

- **RuntimeError message cleanup** — Removed duplicate error ID prefixes from runtime error messages. Added ESLint rule `rill/no-duplicate-error-id` to prevent regression

- **Release infrastructure** — Workflow and `release.sh` use dynamic package discovery instead of hardcoded lists. Adding a new extension requires zero release config changes

## 0.7.2 - 2026-02-08

### Fixed

- **Conditional block postfix parsing** — `(cond) ? { block }` followed by `(expr)` on the next line no longer parses `(expr)` as a postfix invocation of the conditional result. Broadens the v0.7.0 terminator guard to all block then-branches.

## 0.7.1 - 2026-02-08

### Fixed

- **Zero-param closure pipe injection** — `$c()` with explicit empty parens inside loop bodies no longer receives the loop accumulator as an implicit argument. Mirrors the existing guard for host functions.

## 0.7.0 - 2026-02-08

### Removed

- **BREAKING: Built-in parsing functions** — `parse_json`, `parse_auto`, `parse_xml`, `parse_fence`, `parse_fences`, `parse_frontmatter`, `parse_checklist` removed from core. Scripts using these functions will receive `RUNTIME_UNDEFINED_FUNCTION`. Parsing will return as a dedicated extension package.
- **CLI `parse_` prefix detection** — `VALIDATE_EXTERNAL` lint rule no longer flags `parse_*` functions as external data sources

### Fixed

- **Conditional terminator parsing** — `break`/`return` inside `? ` conditionals no longer consumes the next line's parenthesized expression as an invocation

### Added

- **Share button (fiddle)** — Encodes editor source into a `?code=` URL query param via gzip + base64url; copies shareable link to clipboard with feedback states
- **Auto-indent (fiddle)** — New lines match previous line indentation via CodeMirror `defaultKeymap`
- **Multi-line conditionals** — `?` and `!` now work as line-continuation tokens, matching `->` and `=>`

### Changed (ext/claude-code)

- **Live CLI support** — prompt delivered via `-p` flag; stream parser skips non-JSON terminal output
- **Config** — `settingSources` controls plugin/MCP loading; `dangerouslySkipPermissions` flag exposed
- **Defaults** — timeout 30min (was 30s), `--no-session-persistence` and `--setting-sources ''` always on
- **Test host** — `examples/test-host.ts` for manual testing against live Claude CLI

### Changed (web)

- **Fully generated `content/docs/`** — `sync-docs.sh` now generates all files including section `_index.md` and docs hub; no committed files remain in `content/docs/`

### Fixed (web)

- **Mobile navbar** — removed empty hamburger menu; nav links (Docs, Fiddle, Search, GitHub) always visible
- **Mobile code blocks** — added `overflow-x: auto` to prevent code from overflowing the viewport

## 0.6.2 - 2026-02-07

### Fixed

- **Package metadata** — Added missing `"license": "MIT"` field to core, cli, and claude-code package.json

## 0.6.1 - 2026-02-07

### Changed

- **Release workflow** — OIDC trusted publishing replaces `NPM_TOKEN` secret; provenance generated automatically
- **Release workflow** — Node 20 → 24 (required for npm CLI >= 11.5.1)
- **Release pipeline** — `@rcrsr/rill-ext-claude-code` replaces `@rcrsr/rill-ext-example` in publish and tag steps
- **Build** — Core build script auto-generates version data before `tsc`

### Fixed

- **Generated files** — Removed tracked generated files from git; fixed gitignore pattern for nested paths
- **Version lockstep test** — New test asserts `core`, `cli`, and `fiddle` share the same version
- **Tag count assertion** — Fixed pre-existing bug expecting 4 tags instead of 3

## 0.6.0 - 2026-02-07

### Breaking

- **Capture arrow `=>` replaces `:>`** — Enables ligatures in programming fonts; `:>` rejected with `RILL-P006`

### Added

- **rill fiddle** — Browser-based playground at `packages/fiddle` (private, not published)
  - Client-side execution with React 19, CodeMirror 6, and Vite 7
  - rill syntax highlighting, JetBrains Mono with ligatures, dark/light theme
  - Verbose error display with cause, resolution, and documentation links
  - 5 built-in examples, resizable split pane, Cmd/Ctrl+Enter to run
  - 414 tests across 16 test files

- **Claude Code Extension** — PTY-based Claude CLI integration at `packages/ext/claude-code`
  - Host functions: `claude-code::prompt`, `claude-code::skill`, `claude-code::command`
  - Stream JSON parser, structured results with token usage and cost
  - 221 tests covering all 50 requirements

- **Error reporting** — Rich error feedback with call stacks and source context
  - Source snippets with caret underline at error location
  - Contextual suggestions and documentation links via `getHelpUrl(code)`

- **Function metadata** — `returnType` declarations and `requireDescriptions` validation for host functions

### Changed

- **Documentation** — Semantic file naming (`guide-*`, `topic-*`, `ref-*`, `integration-*`), split host integration into two files
- **Monorepo** — pnpm workspaces with `@rcrsr/rill`, `@rcrsr/rill-cli`, `@rcrsr/rill-ext-claude-code`
- **Error system** — Unified `errorId` replaces legacy `code` field; 80% error coverage
- **Code deduplication** — 3 extractions (`isIdentifierOrKeyword`, `detectHelpVersionFlag`, `isValidSpan`)

## 0.5.0 - 2026-02-03

### Added

- **Runtime Version API** — Programmatic access to rill version information
  - `VERSION` constant: Semver string from package.json (e.g., `"0.5.0"`)
  - `VERSION_INFO` constant: Structured object with `major`, `minor`, `patch`, `prerelease` fields
  - Use for logging, diagnostics, or compatibility checks in host applications
  - Generated at build time via `packages/core/scripts/generate-version.ts`

- **Error Taxonomy** — Structured error system with documentation links
  - `ERROR_REGISTRY`: Categorized definitions for all error codes with severity and messages
  - `getHelpUrl(code)`: Returns documentation URL for any error code
  - `renderMessage(error)`: Enhanced error messages with help links and context
  - `createError(code, context)`: Structured error creation with template interpolation
  - New types: `ErrorCategory`, `ErrorSeverity`, `ErrorDefinition`
  - Error reference documentation at `docs/88_errors.md`

- **Introspection API** — Runtime functions for discovering available functions and language reference
  - `getFunctions(ctx)` returns metadata for all registered functions (name, description, params)
  - `getLanguageReference()` returns bundled language reference text for LLM prompt context
  - New types exported: `FunctionMetadata`, `ParamMetadata`
  - Host functions include parameter types and descriptions when registered with metadata

- **Default Operator on Method Calls** — `??` now works after method invocations in member access chains
  - `$dict.method() ?? "default"` returns default if method throws or returns missing
  - `$obj.transform().value ?? 0` handles missing fields after method calls
  - Applies to both dict closures and application callables

- **Pass Statement** — No-op keyword for explicit identity pass-through
  - `pass` returns `$` unchanged; useful in conditional branches
  - Pipe form: `$value -> pass` equivalent to `$value`
  - Conditional: `$cond ? do_something() ! pass` — else branch does nothing
  - Clearer intent than `$` alone in conditional contexts

- **Type-Safe Boolean Negation** — `!` operator enforces boolean operand
  - `!true` returns `false`; `!false` returns `true`
  - `!"string"` throws `RUNTIME_TYPE_ERROR` (no truthy/falsy coercion)
  - Consistent with strict boolean enforcement in conditionals and loops

- **Existence Check Validation** — Parser rejects combining `.?field` with `??`
  - `$data.?field ?? "default"` now throws clear parse error
  - Use `.?field` for boolean existence check OR `??` for default value, not both

### Fixed

- **Closure PipeValue Isolation** — Explicit-param closures no longer inherit caller's `$`
  - Before: `|a, b| { $ }` could access caller's pipe value, causing unintended leakage
  - After: Explicit-param closures see `$` as undefined; must use declared parameters
  - Zero-param closures (`|| { $ }`) still inherit pipe value for dict dispatch compatibility

### Changed

- **Generated Files Location** — Build-time generated files moved to `src/generated/`
  - `version-data.ts` and `introspection-data.ts` now in dedicated directory
  - Directory excluded from version control via `.gitignore`
  - Generator scripts updated to write to new location

## 0.4.5 - 2026-02-02

### Added

- **Variable Dict Keys** — Use variables as dict keys with `$` prefix
  - `[$keyName: value]` uses variable value as key
  - Key must evaluate to string; throws `RUNTIME_TYPE_ERROR` otherwise
  - Combines with static keys: `[name: "Alice", $dynamicKey: 42]`

- **Computed Dict Keys** — Use expressions as dict keys with parentheses
  - `[($expr): value]` evaluates expression as key
  - Full pipe chains supported: `[($prefix -> "{$}_suffix"): value]`
  - Key must evaluate to string; throws `RUNTIME_TYPE_ERROR` otherwise

- **Variable Existence Checks** — Check field existence using variable key
  - `$dict.?$keyName` checks if field exists using variable value
  - Returns boolean without accessing the value
  - Combines with type check: `$dict.?$keyName&string`

- **Computed Existence Checks** — Check field existence using expression
  - `$dict.?($expr)` evaluates expression and checks existence
  - Full pipe chains supported: `$dict.?($a -> "{$}_b")`
  - Combines with type check: `$dict.?($expr)&number`

- **Type-Qualified Existence Checks** — Verify both existence and type
  - `$dict.?field&string` returns true only if field exists AND is string type
  - Supported types: `string`, `number`, `bool`, `closure`, `list`, `dict`, `tuple`
  - Works with all existence check forms: literal, variable, and computed

### Fixed

- **Existence Check in Access Chains** — `.?field` works correctly in chained property access
  - Before: `$data.user.?name` failed when accessing through intermediate dicts
  - After: Access chain completes and returns boolean indicating field existence
  - Properly handles existence check as terminal operation in access chains

## 0.4.4 - 2026-02-02

### Added

- **Inline Closures as Pipe Targets** — Pipe values directly into closure definitions
  - `5 -> |x| { $x + 1 }` pipes value as first argument (returns 6)
  - `7 -> || { $ * 3 }` zero-param closure uses `$` for pipe value (returns 21)
  - Chaining works: `5 -> |x| { $x * 2 } -> |y| { $y + 1 }` (returns 11)
  - Supports type annotations: `42 -> |x: number| { $x * 2 }`

### Improved

- **Helpful Error for `-> !` Misuse** — Clear guidance when negation used incorrectly as pipe target
  - Error: "Negation operator requires an operand. Use prefix syntax: !expr or (!expr)"

### Changed

- **VALIDATE_EXTERNAL Rule** — Skip namespaced functions (`ns::func`) as trusted host APIs
  - Functions like `ccr::read_frontmatter` no longer trigger external input validation warnings

### Fixed

- **SPACING_BRACES Rule** — No longer triggers false positives for string interpolation
  - Fixed index math for closing brace check
  - Only checks the block's opening/closing braces, not `{$var}` inside strings

- **Scope Tracking for Lint Rules** — Rules no longer report false positives for sibling closures
  - LOOP_OUTER_CAPTURE and AVOID_REASSIGNMENT now properly track closure scope boundaries
  - Variables in sibling closures are correctly identified as independent locals

## 0.4.3 - 2026-02-01

### Fixed

- **String Literal Dict Keys** — String literals now parse correctly as dict keys
  - `["blocked": value, "error": value]` parses as dict with string keys
  - Previously misinterpreted as type assertions, causing parse errors
  - Supports all string forms: simple, escaped, multiline

### Changed

- **Documentation** — Updated grammar version to 0.4.2 and refined index links

## 0.4.2 - 2026-02-01

### Added

- **List Spread Operator** — `...` syntax for inline list expansion
  - `[...$list]` spreads list elements inline
  - `[1, ...$middle, 3]` spreads at any position
  - `[...$a, ...$b]` concatenates multiple lists
  - Validates spread target is a list; throws `RUNTIME_TYPE_ERROR` otherwise
  - Works in tuples: `*[...$args]` for argument unpacking

- **Multi-Key Dict Literals** — `[[k1, k2]: value]` syntax in dict definitions
  - `[["get", "head"]: "safe"]` creates entries for both keys with shared value
  - Value evaluated once, assigned to all keys
  - Validates keys are primitives (string, number, boolean)
  - Previously only worked in dispatch; now works in literals

### Changed

- **Documentation** — Added rill cookbook with agent scripting patterns
  - `docs/19_cookbook.md`: Advanced patterns for multi-step workflows
  - Updated README with refined LLM feedback quotes

## 0.4.1 - 2026-02-01

### Added

- **Literal Dict Keys** — Number and boolean literals as dict keys
  - Number keys: `[1: "one", 2: "two"]` parses with numeric keys
  - Boolean keys: `[true: "yes", false: "no"]` parses with boolean keys
  - Type-aware dispatch: `1 -> [1: "one", "1": "string"]` returns `"one"` (number match)
  - String input matches string key: `"1" -> [1: "one", "1": "string"]` returns `"string"`
  - Boolean dispatch: `true -> [true: "yes", false: "no"]` returns `"yes"`
  - Negative number keys: `[-1: "neg"]` parsed as MINUS + NUMBER tokens
  - Float keys: `[3.14: "pi"]` supported
  - Backward compatible: identifier keys remain strings

### Changed

- **Code Cleanup** — Removed unreachable multi-key validation code
  - Removed defensive runtime check in `literals.ts` (parser catches invalid keys)
  - Removed skipped test for unreachable code path
  - Parser test coverage already exists in `parser-syntax-errors.test.ts`

## 0.4.0 - 2026-01-31

### Added

- **Hierarchical Dispatch** — Navigate nested structures with path lists
  - Dict path: `["name", "first"] -> [name: [first: "Alice"]]` returns `"Alice"`
  - List path: `[0, 1] -> [[1, 2, 3], [4, 5, 6]]` returns `2`
  - Mixed path: `["users", 0, "name"] -> [users: [[name: "Alice"]]]` returns `"Alice"`
  - Empty path: `[] -> [a: 1]` returns target unchanged
  - Negative indices: `[0, -1] -> [[1, 2, 3]]` returns `3`
  - Default values: `["a", "missing"] -> [a: [x: 1]] ?? "default"` returns `"default"`
  - Intermediate closure auto-invoke: `["get", "name"] -> [get: ||([name: "Alice"])]` returns `"Alice"`
  - Terminal closure binding: `["req", "draft"] -> [req: [draft: { "key={$}" }]]` returns `"key=draft"`

- **Unified Dispatch** — Pipe to list literals and variable collections
  - List literal dispatch: `0 -> ["a", "b", "c"]` returns `"a"`
  - Negative indices: `-1 -> ["a", "b", "c"]` returns `"c"` (last element)
  - Variable dispatch to dict: `[x: 1, y: 2] :> $d` then `"x" -> $d` returns `1`
  - Variable dispatch to list: `["a", "b"] :> $list` then `0 -> $list` returns `"a"`
  - Default values: `99 -> ["a"] ?? "fallback"` returns `"fallback"`
  - Closure auto-invoke: `[fn: ||{ "result" }] :> $d` then `"fn" -> $d` returns `"result"`
  - Error on type mismatch: `"key" -> [1, 2]` throws `List dispatch requires number index`
  - Error on missing key/index: `5 -> ["a"]` throws `List dispatch: index '5' not found`

### Changed

- **Documentation** — Added hierarchical dispatch to all reference docs
  - `docs/04_operators.md`: Full hierarchical dispatch section with examples
  - `docs/11_reference.md`: Hierarchical dispatch in quick reference tables
  - `docs/15_grammar.ebnf`: Dispatch semantics comment after pipe-target section
  - `docs/99_llm-reference.txt`: Complete dispatch operators section (dict, list, hierarchical)

## 0.3.0 - 2026-01-30

### Breaking

- **Block Expressions Create Closures** — `{ body }` in expression position now produces `ScriptCallable`
  - Before: `{ 5 + 1 } :> $x` stored `6` (eager evaluation)
  - After: `{ 5 + 1 } :> $x` stores a closure; `$x()` returns `6`
  - Before: `[key: { $ + 1 }]` stored the result of `$ + 1`
  - After: `[key: { $ + 1 }]` stores a closure that accepts `$` as argument
  - Before: `type({ "hello" })` returned `"string"`
  - After: `type({ "hello" })` returns `"closure"`
  - Migration: Use `( expr )` for eager evaluation where `{ }` was used before
    - `{ expr } :> $x` → `( expr ) :> $x`
    - `[key: { expr }]` → `[key: ( expr )]`
  - Pipe targets unchanged: `5 -> { $ + 1 }` still returns `6` (creates closure, invokes immediately)

- **Block-Closures Have Implicit `$` Parameter** — Block-closures require exactly one argument
  - `{ $ + 1 } :> $fn` then `$fn()` throws `Missing argument for parameter '$'`
  - `{ $ + 1 } :> $fn` then `$fn(1, 2)` throws `Function expects 1 arguments, got 2`
  - Use `||{ body }` for zero-parameter closures (property-style)

- **Strict Arity Enforcement for All Closures** — Excess arguments now error
  - Before: `||{ 42 } :> $fn` then `$fn(1, 2, 3)` silently ignored extra args
  - After: Same code throws `Function expects 0 arguments, got 3`
  - Applies to all closure forms: `{ }`, `||{ }`, `|x|{ }`, `|x, y|{ }`

### Added

- **Block-Closure Syntax** — `{ body }` creates closure with implicit `$` parameter
  - `{ $ + 1 } :> $increment` then `5 -> $increment` returns `6`
  - `$increment(7)` also works (direct call)
  - Dict values: `[double: { $ * 2 }] :> $obj` then `5 -> $obj.double` returns `10`
  - Collection ops: `[1, 2, 3] -> map { $ * 2 }` returns `[2, 4, 6]`

- **Expression Delimiter Distinction** — Deterministic `{ }` vs `( )` semantics
  - `{ body }` — Deferred execution, produces `ScriptCallable`
  - `( expr )` — Eager evaluation, produces result value
  - Pipe target `-> { }` creates and invokes (same observable result as `-> ( )`)

### Changed

- **Documentation Updates** — Comprehensive closure semantics documentation
  - `docs/06_closures.md`: Added "Expression Delimiters" and "Block-Closures" sections
  - `docs/11_reference.md`: Added expression delimiters table to Quick Reference
  - `docs/15_grammar.ebnf`: Added block expression semantics comments
  - `docs/99_llm-reference.txt`: Added block-closure vs explicit closure section

## 0.2.4 - 2026-01-28

### Breaking

- **`ErrorNode` Renamed to `RecoveryErrorNode`** — Parse recovery error node type changed
  - Before: `stmt.type === 'Error'` for recovery-mode parse errors
  - After: `stmt.type === 'RecoveryError'`
  - `ErrorNode` now refers to the new `error` statement node
  - Migration: Update any code matching on `'Error'` node type to `'RecoveryError'`

- **`DictEntryNode.key` Type Widened** — Dict entry keys accept tuple nodes for multi-key dispatch
  - Before: `DictEntryNode.key` was always `string`
  - After: `DictEntryNode.key` is `string | TupleNode`
  - Affects code that reads dict entry keys directly

### Added

- **Assert Statement** — Validate conditions with `assert`
  - `assert $count > 0` halts with `RUNTIME_ASSERTION_FAILED` if false
  - `assert $valid "custom message"` includes message in error
  - Pipe form: `$value -> assert .len > 0` passes value through unchanged
  - Condition must be boolean (no truthiness)

- **Error Statement** — Halt execution with `error`
  - `error "something went wrong"` halts with `RUNTIME_ERROR_RAISED`
  - Pipe form: `$msg -> error` uses piped string as message
  - Interpolation: `error "failed at step {$step}"`
  - Conditional: `($count == 0) ? { error "empty input" }`

- **Dict Dispatch** — Pipe a value to a dict to match keys
  - `$val -> [apple: "fruit", carrot: "vegetable"]` returns matched value
  - Default: `$val -> [a: 1, b: 2] ?? "unknown"` returns default on no match
  - Multi-key: `$method -> [["GET", "HEAD"]: "safe", ["POST"]: "unsafe"]`
  - Matched closures auto-invoke
  - Throws `RUNTIME_PROPERTY_NOT_FOUND` if no match and no default

- **List Membership Methods** — 3 methods for checking list contents
  - `.has(value)` — deep equality check for single value
  - `.has_any([candidates])` — true if list contains any candidate
  - `.has_all([candidates])` — true if list contains all candidates

- **Design Principles Doc** — `docs/18_design-principles.md` covers rillistic idioms
  - 6 core principles that break mainstream habits
  - Patterns for pipes, sealed scopes, value semantics

### Fixed

- **USE_DEFAULT_OPERATOR False Positives** — Rule no longer flags negated pipe conditionals (`-> ! { }`)
  - Before: `value -> ! { error_handler() }` triggered "Use ?? for defaults" suggestion
  - After: Only flags explicit `.?field` existence checks with else branches
- **VALIDATE_EXTERNAL False Positives** — Rule no longer flags host calls already wrapped in type assertions
  - Before: `parse_json($input):dict` and `ccr::read($path):string` still triggered "validate external" warnings
  - After: Skips host calls that have an immediate `:type` assertion
- **Type Safety in Check Rules** — Replaced `as any` casts with proper AST node types across 6 files

## 0.2.3 - 2026-01-27

### Fixed

- **SPACING_BRACES False Positives** — Rule no longer flags string interpolation braces inside multi-line blocks
  - Before: `{$var}` inside strings triggered "Space required before closing brace }" diagnostics
  - After: Only inspects the actual block brace lines, ignoring interior content
- **SPACING_BRACES Error Location** — Closing brace violations now report the correct line
  - Before: Pointed at the opening `{` line
  - After: Points at the closing `}` line

## 0.2.2 - 2026-01-27

### Fixed

- **LOOP_ACCUMULATOR False Positives** — Rule no longer flags captures only used within the iteration
  - Before: Any `:>` capture inside a loop body triggered the diagnostic
  - After: Only fires when a captured variable is referenced in the loop condition
  - Applies to both `cond @ block` (while) and `@ block ? cond` (do-while) forms
  - Message now names the specific variables: `$x captured in loop body but referenced in condition`

## 0.2.1 - 2026-01-27

### Fixed

- **Frontmatter Lexing** — Lexer now scans frontmatter content as raw text between `---` delimiters
  - Before: Files with apostrophes or special characters in frontmatter caused `Unexpected character` errors
  - After: Frontmatter content is opaque to the lexer; any characters are valid

- **String Interpolation Error Locations** — Errors inside `{expr}` now report correct source positions
  - Before: Locations were relative to the interpolation fragment (e.g., line 1, column 1)
  - After: Locations are absolute within the original source file
  - Added `baseLocation` parameter to `tokenize()` for sub-parsing with correct offsets

- **`rill-check` Parse Error Recovery** — Parse errors are now reported as diagnostics instead of crashes
  - Before: `rill-check` exited with unhandled error on first parse failure
  - After: Reports first parse error as a formatted diagnostic with location
  - Uses `parseWithRecovery()` to handle both `LexerError` and `ParseError`

- **`rill-check` Entry Point** — CLI now executes when invoked via npm bin shims
  - Before: `import.meta.url` guard failed when run through `npx` or global link
  - After: Uses environment variable detection matching `rill-exec` and `rill-eval`

- **CLI Version Reading** — All three CLI tools read version from `package.json` at runtime
  - Before: `rill-check` had hardcoded `"0.1.0"`; `rill-exec` had fallback `"0.1.0"`
  - After: Shared `readVersion()` in `cli-shared.ts` used by all CLI tools

## 0.2.0 - 2026-01-26

### Breaking

- **Mandatory Host Function Type Declarations** — `params` is now required in `HostFunctionDefinition`
  - Before: `functions: { add: (args) => args[0] + args[1] }` (raw `CallableFn`)
  - After: `functions: { add: { params: [...], fn: (args) => args[0] + args[1] } }`
  - Backward compatibility for untyped functions removed
  - Migration: Wrap all host functions in `{ params: [...], fn: ... }` format

- **Triple-Quote Strings Replace Heredocs** — `<<EOF...EOF` syntax removed, use `"""..."""`
  - `"""content"""` for multiline strings with interpolation support
  - Opening newline after `"""` skipped automatically (Python-style)
  - Nested triple-quotes inside interpolation produce clear error
  - AST field renamed: `isHeredoc` → `isMultiline`
  - Using `<<` produces helpful error suggesting triple-quote alternative

### Added

- **Static Analysis Tool** — `rill-check` CLI for linting rill scripts
  - 25 validation rules across 9 categories: naming, flow, collections, loops, conditionals, closures, types, strings, formatting
  - Auto-fix support via `--fix` flag for fixable issues
  - Configuration file support (`.rillcheck.json`) for enabling/disabling rules
  - Output formats: `--format text` (default) or `--format json`
  - Rule categories:
    - **Naming**: snake_case enforcement for variables, closures, dict keys
    - **Flow**: capture patterns, branch structure
    - **Collections**: break in parallel ops, prefer map over each, fold intermediates
    - **Loops**: accumulator usage, prefer do-while, use each for iteration
    - **Conditionals**: default operator, condition type validation
    - **Closures**: bare dollar in stored closures, brace style, late binding
    - **Types**: unnecessary assertions, external validation
    - **Strings**: `.empty` over `== ""`
    - **Formatting**: spacing, indentation, implicit `$` patterns

- **CLI Commands** — Two new commands for executing rill scripts from the command line
  - `rill-exec <file> [args...]` — Execute a rill script file with arguments
    - Arguments passed as `$` list (all strings, no type conversion)
    - Stdin support: `rill-exec -` reads script from stdin
    - Module imports via `use:` frontmatter declarations
    - Exit codes: `true`/non-empty → 0, `false`/empty → 1, `[code, msg]` → custom
  - `rill-eval <expression>` — Evaluate a rill expression directly
    - `$` initialized to empty list `[]`
    - No module imports (inline evaluation only)
  - Both support `--help` and `--version` flags
  - Structured error output with line numbers and error codes

- **CLI Tools Documentation** — `docs/17_cli-tools.md` covering all three CLI commands
  - `rill-exec`: file execution, stdin, arguments, frontmatter modules, exit codes
  - `rill-eval`: expression evaluation with examples
  - `rill-check`: options, output formats, configuration, full lint rule table (29 rules)
  - Linked from `docs/00_INDEX.md` under Integration section

- **Dynamic Field Access** — Variable and computed keys for dict/list access
  - `$dict.$key` — Use variable value as dict key
  - `$dict.($i + 1)` — Computed expression as key
  - `$dict.(a || b)` — Alternative keys (fallback)
  - Type validation: keys must be string or number

- **Extension System** — API for creating reusable host function packages
  - `ExtensionFactory<TConfig>` type for configuration-based factories
  - `prefixFunctions(namespace, functions)` for namespacing extensions
  - `emitExtensionEvent(ctx, event)` for structured logging
  - `ExtensionEvent` type with severity levels and timestamps

- **Module Loader** — `loadModule()` function for frontmatter-based imports
  - Resolves modules relative to importing script
  - Caches by canonical path for efficiency
  - Circular dependency detection with clear error chain
  - Parses `use:` and `export:` frontmatter declarations

- **6 new lint rules** for `rill-check`:
  - `LOOP_OUTER_CAPTURE` — Detects outer-scope variable capture inside loops; suggests `fold`/accumulator
  - `SPACING_BRACKETS` — Validates bracket spacing (`$list[ 0 ]` → `$list[0]`); auto-fixable
  - `IMPLICIT_DOLLAR_METHOD` — Detects `$.upper()` → suggests `.upper`
  - `IMPLICIT_DOLLAR_FUNCTION` — Detects `log($)` → suggests `-> log`
  - `IMPLICIT_DOLLAR_CLOSURE` — Detects `$fn($)` → suggests `-> $fn`
  - `isBareReference()` helper for O(1) bare `$` detection in AST nodes

### Fixed

- **Frontmatter Parser Whitespace** — Parser now preserves whitespace in frontmatter content
  - Before: Token concatenation lost inter-token spaces, breaking YAML parsing
  - After: Raw source text captured between `---` delimiters
  - Fixes: `use: [{mod: ./path}]` now parses correctly as YAML

- **Zero-Parameter Function Pipe Injection** — Functions with `params: []` no longer receive automatic pipe value
  - Before: `timestamp()` with `params: []` received pipe value as first argument
  - After: `timestamp()` with `params: []` receives empty args array as declared
  - Functions without `params` field still receive pipe value (application callables)

### Changed

- **Deprecated `src/cli.ts`** — Use `rill-exec` or `rill-eval` instead; will be removed in v1.0

- **Documentation** — Added scope/loop pitfall guidance across 3 docs
  - `docs/03_variables.md`: Common mistake callout for outer-scope capture in loops
  - `docs/05_control-flow.md`: Multiple state values pattern using `$` as state dict
  - `docs/07_collections.md`: Warning about loop body scope limitations
  - All host function examples updated to typed format

- **Evaluator Mixin Documentation** — Added design rationale in `evaluator.ts`
  - Documents circular method dependencies between mixins
  - Explains shared mutable state requirements

- **Test updates** — Replaced `heredoc` references with triple-quote strings in frontmatter and content-parser tests

## 0.1.0 - 2026-01-23

### Breaking

- **`each` break returns partial results** — Break in `each` now returns collected results instead of break value
  - Before: `[1,2,3] -> each { ($ == 2) ? break ! $ }` returned `2` (break value)
  - After: Same code returns `[1]` (partial results before break)
  - Rationale: `each` now always returns `RillValue[]`, making return type predictable
  - Use `while` loop if break value semantics are needed

- **Strict Null Elimination** — All undefined/missing access now throws errors instead of returning `null`
  - `$undefined` throws `Undefined variable: $undefined` (was `null`)
  - `$` without pipe context throws `Undefined variable: $`
  - `$dict.missing` throws `Dict has no field 'missing'` (was `null`)
  - `$list[99]` throws `List index out of bounds: 99` (was `null`)
  - `.at(-1)` throws `List index out of bounds` (was `null`)
  - Empty scripts throw `Undefined variable: $` (implicit `$` evaluation)
  - Use `??` for default values or `.?` for existence checks when missing values are expected

### Added

- **Script-Level Return** — `return` now exits entire script, not just blocks
  - `"result" -> return` exits script early with value
  - Stops executing remaining statements
  - Works with conditionals: `$done ? ("early" -> return)`
  - `stop()` and `error()` removed from docs (host-provided, not built-in)

- **Typed Host Functions** — Declarative parameter types with runtime validation
  - Declare types: `{ params: [{ name: 'x', type: 'string' }], fn: (args) => ... }`
  - Supported types: `string`, `number`, `bool`, `list`, `dict`
  - Default values: `{ name: 'count', type: 'number', defaultValue: 1 }`
  - Clear error messages: `expects parameter 'x' (position 0) to be string, got number`
  - Mixed definitions: typed and untyped functions in same context
  - Exports: `HostFunctionDefinition`, `HostFunctionParam`, `validateHostFunctionArgs`

- **Style Guide** — `docs/16_conventions.md` with idiomatic patterns
  - Naming: snake_case for variables, closures, dict keys
  - Spacing: operators spaced, braces spaced inside, parentheses tight
  - Implicit `$` shorthand: `.method` not `$.method()`, `func` not `func($)`
  - No throwaway captures: use line continuation instead
  - Chain continuations: 2-space indent on continued lines

- **LLM Reference** — `docs/99_llm-reference.txt` compact plain-text reference
  - Single-file format optimized for LLM context windows
  - Covers syntax, operators, control flow, common mistakes
  - Includes style conventions summary

### Changed

- **Evaluator Decomposition** — Replaced 2980-line `evaluate.ts` monolith with mixin-based architecture
  - `src/runtime/core/eval/base.ts` — Abstract base class with shared state and utilities
  - `src/runtime/core/eval/evaluator.ts` — Composed evaluator combining all mixins
  - Mixins in `src/runtime/core/eval/mixins/`:
    - `core.ts` — Statement sequencing, blocks, pipe operations
    - `literals.ts` — Strings, numbers, booleans, lists, dicts
    - `variables.ts` — Variable declaration, capture, scope management
    - `expressions.ts` — Binary/unary operators, comparisons
    - `control-flow.ts` — Conditionals, while/do-while loops, break/return
    - `collections.ts` — `each`, `map`, `filter`, `fold` operators
    - `closures.ts` — Closure definition, invocation, method calls
    - `extraction.ts` — Destructuring, slicing, spread operations
    - `types.ts` — Type assertions and checks
    - `annotations.ts` — Statement annotations (`^(limit: N)`)
  - New test suites: `evaluator-base`, `evaluator-composition`, `*-mixin` tests
  - No user-facing changes

## 0.0.5 - 2026-01-21

### Changed

- **Parser Refactor** — Consolidated bare host call parsing into `parseBareHostCall` helper
  - Removes duplicate logic from `parsePrimary`, `parsePipeTarget`, and `parseIteratorBody`
  - No user-facing changes

- **Lexer Refactor** — Replaced keyword switch statement with `KEYWORDS` lookup table
  - Moves keyword definitions to `operators.ts` for consistency with operator tables
  - No user-facing changes

- **Runtime Refactor** — Removed duplicate `isDict` and `isCallable` from `values.ts`
  - Now imports from `callable.ts` where canonical definitions live
  - No user-facing changes

## 0.0.4 - 2026-01-21

### Added

- **Bare Function Names in Iterators** — Collection operators accept bare function names as body
  - `[1, 2, 3] -> each double` calls `double($)` for each element
  - Namespaced functions work: `[1, 2, 3] -> map math::square`
  - Equivalent to `{ func($) }` block form

- **Pipe Variable Access Chains** — `$[idx]` and `$.field` syntax without identifier
  - `$[0]` accesses first element of pipe value
  - `$.name` accesses field on pipe value
  - Works in pipe targets: `-> $[0]` or `-> $.field`

- **Accumulator in Grouped Expressions** — `$@` available in fold/each grouped bodies
  - `[1, 2, 3] -> fold(0) ($ + $@)` sums to 6
  - `[1, 2, 3] -> each(0) ($@ + $)` produces running sum `[1, 3, 6]`

- **Accumulator in Closure Bodies** — `$@` accessible in iterator closures
  - `[1, 2, 3] -> fold(0) |x| { $x + $@ }` works correctly
  - Closures receive accumulator via defining scope

### Fixed

- **Strict Boolean Enforcement** — Conditionals, loops, and filters require boolean values
  - `$val -> ? "yes" ! "no"` requires `$val` to be boolean (not truthy/falsy)
  - `(cond) @ { body }` while condition must be boolean
  - `@ { body } ? (cond)` do-while condition must be boolean
  - `-> filter { predicate }` predicate must return boolean
  - Non-boolean values throw `RuntimeError` with descriptive message
  - Migration: use comparisons (`.empty`, `.eq()`, `> 0`) instead of truthy values

- **Variable Access Chain in Iterators** — `$[1]` and `$.field` now work as iterator bodies
  - `[[1,2], [3,4]] -> each $[0]` returns `[1, 3]`
  - `[{a:1}, {a:2}] -> each $.a` returns `[1, 2]`

## 0.0.3 - 2026-01-21

### Fixed

- **Implicit Property Access** — `.field` now works as sugar for `$.field`
  - `[a: 1] -> .a` returns `1` (falls back to dict property when method not found)
  - `-> $.field` works as pipe target (property access on pipe value)
  - Chained access: `[a: [b: 1]] -> .a.b` returns `1`
- **Type Errors** — Added `PostfixExprNode` to `PipeTargetNode` union for chained method pipe targets

## 0.0.2 - 2026-01-21

### Added

- **Capture Operator (`:>`)** — Variable assignment that continues the chain
  - `"hello" :> $x -> .upper` captures "hello" into `$x`, result is "HELLO"
  - Multiple captures: `"a" :> $first -> "{$}b" :> $second -> "{$}c"`
  - Line continuation: `:>` at line start continues previous chain
  - Distinction: `-> $var` terminates chain, `:> $var` continues it

- **Method Shorthand in Iterators** — `.method` as body form for collection operators
  - `["hello", "world"] -> each .upper` returns `["HELLO", "WORLD"]`
  - `["  hi  ", " there "] -> map .trim` returns `["hi", "there"]`
  - Supports arguments: `["a", "b"] -> map .pad_start(3, "0")`
  - Equivalent to `{ $.method() }` block form

- **Namespaced Functions** — Host functions can use `::` separator for organization
  - Register: `functions: { 'math::add': (args) => ... }`
  - Call: `math::add(1, 2)` or `5 -> math::double`
  - Supports multi-level: `io::file::read("path")`

- **Pipe-style Dict Closure Invocation** — Closures in dicts can receive piped values
  - `5 -> $math.double()` passes `5` to `$math.double` closure
  - Supports nested access: `7 -> $obj.utils.transform()`
  - Enables method-like chaining: `5 -> $math.double() -> $math.triple()`

- **Documentation Example Tester** — Validates code blocks in markdown files
  - Run `npx tsx scripts/test-examples.ts docs/` to test all examples
  - Supports ` ```rill ` fenced blocks with mock host functions
  - Auto-skips error demonstrations and continuation markers

### Changed

- **Scope Isolation** — Statements are sibling scopes, not a sequence
  - `$` is immutable within a scope; flows only via explicit `->`
  - Siblings inherit parent's `$`, not previous sibling's result
  - Child scopes read parent variables but cannot reassign them
  - Variables captured via `:>` are promoted to containing block scope
  - Empty block `{}` returns inherited `$`

- **While Loop Semantics** — `@` requires boolean condition
  - `cond @ body` — while loop (cond must evaluate to boolean)
  - `@ body ? cond` — do-while (body executes first, then checks condition)
  - Non-boolean conditions throw runtime error
  - Do-while returns body result, not condition result

- **Documentation Conventions** — Standardized host function naming
  - Host functions use `app::` namespace prefix (e.g., `app::prompt`, `app::fetch`)
  - Built-in functions remain unqualified (e.g., `log`, `range`, `parse_json`)
  - Docs updated across all guides for consistency

### Removed

- **`list @ body` For-Each Syntax** — Use `each` operator instead
  - Before: `[1, 2, 3] @ { $ * 2 }`
  - After: `[1, 2, 3] -> each { $ * 2 }`
  - `@` now exclusively handles while and do-while loops


### Breaking Changes

- **Scope isolation changes `$` behavior between statements**
  - Before: `"hello"; $` returned "hello" (sibling inherited previous result)
  - After: `"hello"; $` returns parent's `$` (siblings don't affect each other)
  - Migration: Use explicit capture `"hello" :> $val; $val` or chain `"hello" -> $`

- **`list @ body` syntax removed**
  - Attempting `[1, 2, 3] @ { body }` throws error requiring boolean condition
  - Migration: Use `[1, 2, 3] -> each { body }` for iteration

## 0.0.1 - 2025-01-20

Initial release.

### Added

- **Core Language**
  - Pipe operator (`->`) for data flow
  - Variables (`$name`) with type locking on first assignment
  - Closures (`|x, y| { ... }`) with lexical scoping
  - Dicts (`[key: value]`) and lists (`[a, b, c]`)
  - Tuples for structured destructuring
  - String interpolation (`"Hello, {$name}"`)
  - Heredoc strings for multi-line content

- **Control Flow**
  - Ternary conditionals (`$x ? "yes" ! "no"`)
  - Pattern matching with regex (`/<pattern>/`)
  - `while` and `do-while` loops with pipe input
  - `for` loops over iterators
  - `break` and `return` statements
  - `each`, `map`, `filter`, `fold` collection operators

- **Runtime**
  - `parse()` and `execute()` API
  - `createRuntimeContext()` for host configuration
  - `createStepper()` for step-by-step execution
  - Host-provided functions and variables
  - `callable()` for first-class host functions
  - Observability callbacks (`onStepStart`, `onStepEnd`, `onCapture`, etc.)
  - Cancellation via `AbortSignal`
  - Timeout support for async functions
  - Auto-exceptions for pattern-matched error handling

- **Built-in Functions**
  - `type`, `identity`, `log`, `json`
  - `parse_json`, `parse_xml`, `parse_fence`, `parse_fences`
  - `parse_frontmatter`, `parse_checklist`, `parse_auto`
  - `enumerate`, `range`, `repeat`

- **Built-in Methods**
  - String: `.len`, `.trim`, `.upper`, `.lower`, `.split`, `.lines`, `.join`
  - String: `.starts_with`, `.ends_with`, `.contains`, `.replace`, `.replace_all`
  - String: `.match`, `.is_match`, `.index_of`, `.pad_start`, `.pad_end`, `.repeat`
  - Collection: `.head`, `.tail`, `.first`, `.at`, `.empty`
  - Dict: `.keys`, `.values`, `.entries`
  - Conversion: `.str`, `.num`
  - Comparison: `.eq`, `.ne`, `.lt`, `.le`, `.gt`, `.ge`

- **Error Handling**
  - `RillError` base class with source locations
  - `ParseError`, `RuntimeError`, `AbortError`, `TimeoutError`
  - `AutoExceptionError` for pattern-matched failures
  - Structured error codes (`RILL_ERROR_CODES`)

- **Documentation**
  - Language reference guide
  - Host integration guide
  - Collection operators guide
  - Iterator guide
  - String methods guide
  - Example workflows
  - Formal EBNF grammar
