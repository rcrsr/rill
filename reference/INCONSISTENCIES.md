# Known inconsistencies

*Observed disagreements in the reference, collected before anyone decides them.*

Each row is a disagreement between two built rules, or between a rule and the runtime. A row is a
candidate for a decision, never a rule. `pnpm ref lint` and `pnpm ref check` do not treat this file as a concept.

[#670](https://github.com/rcrsr/rill/issues/670) reviews every concept file and decides every row
here. 0.24.0 does not ship until it closes.

## Ids and edges

Every row has an `Id` that is never reused or renumbered, so a decided row leaves a gap. Findings
in [AUDIT.md](AUDIT.md) use `D-nn` ids. The `Affects` column records what deciding the row changes:

| Part | Meaning |
|------|---------|
| Class | `Decision`: the owner chooses the behavior. `Amendment`: the reference contradicts itself or a locked test, the runtime agrees with one side, and only wording changes. `Defect?`: a rule exists, an equivalent form already complies, and the row names no locked test that pins the deviation; a candidate to move to Findings |
| Rules | Each rule the row names, with the rules that cite it. A decision that amends the rule reaches those too |
| With | Rows that are the same decision. Decide them together |
| After | Rows to decide or fix first, because their outcome changes this row's expected result. Transitive. An issue number stands for a decided row that has been removed; its pending rule gives the direction |
| Then | Rows whose expected result this decision changes. Transitive |
| See | Rows that touch the same code path or concept without changing this row's expected result |
| Pinned | Locked tests the row names as pinning the runtime's side. A decision against them changes a locked test |

`After` and `Then` are directed and name a specific behavior. Never link two rows only because they
share a concept. When a row is added, decided, or removed, update the rows that name it.

## Adding a row

1. Probe the behavior against `packages/core/dist`, per [CLAUDE.md](CLAUDE.md) "Probing the
   runtime". Put the evidence in the row: the source, the observed result, and the rules involved.
2. Group the row under a `##` heading per topic. Add a heading when no topic fits.
3. Name every concept the row touches in the Concept column.
4. Add the row even when the disagreement sits outside the file you are working on.
5. Give the row the next unused `Id`, and fill `Affects` per "Ids and edges".

## Deciding a row

1. Bring the question to the owner with the rules involved, the evidence, and a proposed amendment.
2. File the issue that records the decision.
3. Write the decided behavior as a `{pending #N}` rule in the owning concept, and add the issue to
   "Issues filed".
4. Remove the row. Remove the heading when no row remains under it.

A defect, where the runtime breaks a rule nobody disputes, is not a row here. While the audit is
open it goes in the [AUDIT.md](AUDIT.md) Findings table; otherwise file it as an issue.

## Issues filed

Every issue filed from a row here or from an [AUDIT.md](AUDIT.md) finding. Add a line when an issue
is filed, and keep it after the row is removed, so the link from a decision to its issue survives.

| Issue | Records | Rows and findings |
|-------|---------|-------------------|
| [#683](https://github.com/rcrsr/rill/issues/683) | The order of every decision and defect below; update its checklists as rows are decided | All |
| [#681](https://github.com/rcrsr/rill/issues/681) | A halt is catchable only when no probe could have ruled it out; step, depth, and in-flight limits and host contract violations always escape `guard` | Decided I-98, I-97, I-07, now removed; the rules are `halt.probe-rule`, `halt.limit-fatal`, `halt.host-contract`, and `halt.world-failure`. Sets the direction of D-01, D-05, D-16, D-22, D-28, D-37, D-38, and of every row whose `Affects` says `After: #681` |
| [#682](https://github.com/rcrsr/rill/issues/682) | A conversion probe, `=?type` | Decided the conversion part of I-99; the rules are in `conversion-probe`. The regex and `json` probes in I-99 are not filed |
| [#685](https://github.com/rcrsr/rill/issues/685) | `debounce`, `throttle`, `sample`, and `idle_flush` measure real arrival time | Decided I-89, now removed; the rules are `time-domain.arrival`, `debounce.quiet`, `throttle.interval`, `sample.interval`, and `batch.idle-flush`. Removed the time-domain part of D-02. I-100 holds the details left open |
| [#686](https://github.com/rcrsr/rill/issues/686) | `break` stops at the function call boundary and halts RILL-R002 | Decided I-54, now removed; the rule is `break.function` |
| [#687](https://github.com/rcrsr/rill/issues/687) | The core error set holds every code a runtime halt or an invalid value can carry, and no other atom | Decided I-73, now removed; the rule is `error-code.carried` |
| [#688](https://github.com/rcrsr/rill/issues/688) | A datetime holds whole milliseconds; `unix:` and `.add` halt `#INVALID_INPUT` on a fraction | Decided I-38 and I-86, now removed; the rules are `datetime.whole-ms` and `datetime.add.whole-ms`. Unblocks D-24 |
| [#689](https://github.com/rcrsr/rill/issues/689) | An unknown `.name` halts RILL-R007 in every form; RILL-R003 is for a method of another kind | Decided I-12, now removed; the rule is `method.name-form`, which replaces `selection.no-name` and `selection.map-name` when built |
| [#690](https://github.com/rcrsr/rill/issues/690) | Every read and iteration keeps the declared type of the part it returns | Decided I-42, now removed; the rules are `carried-type.entry` and `carried-type.map-value`. The tuple case breaks `carried-type.element` |
| [#691](https://github.com/rcrsr/rill/issues/691) | A wrong-type built-in argument halts RILL-R001 for every operator | D-28, D-37, D-38 |
| [#692](https://github.com/rcrsr/rill/issues/692) | `datetime(unix:)` skips the range check and ignores other components | D-03, D-34 |
| [#693](https://github.com/rcrsr/rill/issues/693) | Annotations are accepted in places and shapes the reference rejects | D-30, D-31, D-35 |
| [#694](https://github.com/rcrsr/rill/issues/694) | `docs/llm/` states five things the language does not do | D-06, D-07, D-08, D-09, D-10 |
| [#695](https://github.com/rcrsr/rill/issues/695) | Three error texts give wrong advice | D-11, D-12, D-24 |
| [#696](https://github.com/rcrsr/rill/issues/696) | The reference checker drops a production, and the examples mock host ignores `model` | D-15, D-27 |
| [#697](https://github.com/rcrsr/rill/issues/697) | The host `timeout` option accepts values a timer cannot hold | D-02 |
| [#698](https://github.com/rcrsr/rill/issues/698) | RILL-P015 fires at 75 nested levels, not 150 | D-04 |
| [#699](https://github.com/rcrsr/rill/issues/699) | `.eq` and `.has` accept streams and iterators that `==` rejects | D-13 |
| [#700](https://github.com/rcrsr/rill/issues/700) | A stream type compares its parts by equality, not by acceptance | D-14 |
| [#701](https://github.com/rcrsr/rill/issues/701) | A construct with no `$` bound reads a missing value instead of halting RILL-R005 | D-17 |
| [#702](https://github.com/rcrsr/rill/issues/702) | An invalid value used as a condition hides the halt it holds | D-18 |
| [#703](https://github.com/rcrsr/rill/issues/703) | A stored `iterate` iterator counts steps across separate reads | D-19 |
| [#704](https://github.com/rcrsr/rill/issues/704) | A `use<>` source module sees its caller's variables and `$` | D-20 |
| [#705](https://github.com/rcrsr/rill/issues/705) | A string past the maximum length raises a raw error with no code | D-21 |
| [#706](https://github.com/rcrsr/rill/issues/706) | `.local_offset` accepts any receiver | D-23 |
| [#707](https://github.com/rcrsr/rill/issues/707) | An `ordered` options argument to `batch` exposes an internal key | D-25 |
| [#708](https://github.com/rcrsr/rill/issues/708) | An empty spread into a zero-parameter built-in halts | D-26 |
| [#709](https://github.com/rcrsr/rill/issues/709) | `destruct <` and `slice <` halt RILL-P001, not RILL-P007 | D-29 |
| [#710](https://github.com/rcrsr/rill/issues/710) | A duplicate key in a dict or ordered literal is silently overwritten | D-32 |
| [#711](https://github.com/rcrsr/rill/issues/711) | An outer type on a scalar halts RILL-P001, not RILL-P006 | D-33 |
| [#712](https://github.com/rcrsr/rill/issues/712) | A malformed frontmatter delimiter is accepted | D-36 |
| [#713](https://github.com/rcrsr/rill/issues/713) | `json` reports a held code block as a function | D-39 |
| [#715](https://github.com/rcrsr/rill/issues/715) | A null host variable reaches the script | D-40 |
| [#716](https://github.com/rcrsr/rill/issues/716) | An annotation inside parentheses drops the value's declared type | D-41 |
| [#717](https://github.com/rcrsr/rill/issues/717) | Function equality counts annotations and the defining scope | D-42 |
| [#718](https://github.com/rcrsr/rill/issues/718) | A union keeps a tuple or ordered member that another member accepts | D-43 |
| [#719](https://github.com/rcrsr/rill/issues/719) | `$h -> $(1)` halts when `$h` is a host function | D-44 |
| [#720](https://github.com/rcrsr/rill/issues/720) | The contributor guide and the lock script call the locked tests the specification | D-45 |
| [#721](https://github.com/rcrsr/rill/issues/721) | A method on a parenthesized invalid value does not halt | D-46 |
| [#722](https://github.com/rcrsr/rill/issues/722) | `$s()` reads a stream past 10,000 chunks | D-47 |

## Host property functions and `self`

`selection.property` calls a host property function the host counterpart of a held block
(`code-block.access`). The two behave differently in each row below.

| Id | Inconsistency | Held block | Host property function | Concept | Affects |
|----|---------------|------------|------------------------|---------|---------|
| I-01 | What the body sees on access | The enclosing `$` (`code-block.access`), so `$d.c` at top level halts RILL-R005. Dispatch binds the selector (`dispatch.block`) | The collection it is selected from, as `self`, under every selecting form | `selection`, `code-block` | Decision. Rules: `code-block.access` (cited by `code-block.access-call`, `dispatch.map-block`, `selection.property`), `dispatch.block` (cited by `code-block.each-time`, `code-block.assert-construct`). With: I-02, I-03, I-04, I-05, I-06. |
| I-02 | Reads that select no entry | Halt `#TYPE_MISMATCH` (`code-block.non-selecting`) | Pass the function through uncalled: `.values`, `.entries`, and `seq` yield it as a value | `selection`, `code-block` | Decision. Rules: `code-block.non-selecting` (cited by `dict.entries.order`, `dict.first.iterator`, `dict.values.order` and 8 more). With: I-01, I-03, I-04, I-05, I-06. See: D-39. |
| I-03 | Receivers that run it | A list or tuple element runs on selection | Only a dict or ordered receiver runs it: `list[$p] => $l` then `$l[0]` returns it uncalled | `selection` | Decision. With: I-01, I-02, I-04, I-05, I-06. |
| I-04 | Shape of `self` | Not applicable | A dict arrives as a plain record, an ordered as its internal `__rill_ordered` form | `selection`, `host-boundary` | Decision. With: I-01, I-02, I-03, I-05, I-06. See: D-25, I-92. |
| I-05 | An argument replaces `self` | Not applicable | `self` is the function's first parameter, so `$d.f(1)` passes `1` as `self` and drops the receiver | `selection`, `invocation` | Decision. With: I-01, I-02, I-03, I-04, I-06. |
| I-06 | A bare call | Not applicable | `$p()` halts RILL-R044 naming the parameter `self`, not the rule that the function runs only when selected | `invocation` | Decision. With: I-01, I-02, I-03, I-04, I-05. |

## Rules the runtime contradicts

Found by the [AUDIT.md](AUDIT.md) slices and probed on `main` at a897cfc3 unless a row names another
commit. In each row the runtime may be the intended behavior, so the row is collected rather than
filed as a defect.

| Id | Inconsistency | Rule says | Runtime does | Concept | Affects |
|----|---------------|-----------|--------------|---------|---------|
| I-08 | Interpolating a datetime | `interpolation.printed`: a value inserts as the string conversion yields it | `"at {$d}"` inserts `2024-01-15T00:00:00.000Z`, while `$d -> string` halts RILL-R036 | `interpolation`, `datetime`, `conversion` | Decision. Rules: `interpolation.printed` (cited by `log.text`, `list.join.separator`, `conversion.no-string-form` and 2 more). With: I-31, I-40, I-91. |
| I-09 | An assertion suffix on a construct body | `code-block.assert`: a construct body asserts on every run | `5 -> pass { "a" }:string` halts `#TYPE_MISMATCH` "expected string, got number", and `0 -> while ($ < 3) do { $ + 1 }:?number` returns `true`: the suffix checks the construct's result | `code-block`, `pass`, `loop` | Decision. Rules: `code-block.assert`. With: I-53. See: #686. |
| I-11 | A filter predicate that returns an invalid value | `filter.bool`: a non-bool result halts `#TYPE_MISMATCH` | An invalid result halts RILL-R001 "filter: predicate returned an invalid value", catchable. A number result halts `#TYPE_MISMATCH` | `filter`, `invalid-value` | Decision. Rules: `filter.bool`. After: D-18, #681. See: #681. |
| I-13 | An opener left unclosed at end of input | The RILL-P005 registry entry: a missing closing parenthesis, bracket, or brace | `(1 + 2` and `list[1, 2` halt RILL-P005. `{ 1`, `fn(x) {`, a bare `(`, and `dict[a:` halt RILL-P001. Probed at a70ec9dc | `token` | Decision. With: I-67. |
| I-14 | A carriage return with no line feed after it | `source-text.line-end` names only LF and CR LF | Outside a string, `1` CR `+ 2` returns 3 and a comment runs past it, so it acts as a space. Inside a one-line string it halts RILL-L001, pinned by `lexer.test.ts`. Probed at a70ec9dc | `source-text`, `string` | Decision. Rules: `source-text.line-end`. Pinned: `lexer.test.ts`. |
| I-16 | Static `use<>` identifier errors | `use.static-id`: text that is not a scheme, a colon, and a dotted path is rejected with RILL-P022 | `use<host>` and `use<ho-st:a>` halt RILL-P020, and `use<host:>` RILL-P021. `use<:str>`, `use<host:a.>`, and `use<"host:str">` halt RILL-P001, and `use<host:1a>` RILL-L003. `use<host:a-b>` and `use<host:a:b>` halt RILL-P022. Locked tests in `use-expr.test.ts` pin RILL-P020 and RILL-P021. Probed at da098e5d | `use` | Decision. Rules: `use.static-id`. With: I-77. Pinned: `use-expr.test.ts`. |
| I-17 | Halts that carry only an error code | `halt.error-id`: every halt carries an error id | `1 == "1"` halts `#TYPE_MISMATCH` and a call after `dispose()` halts `#DISPOSED`, each a `RuntimeHaltSignal` with no `errorId`. `error`, `assert`, and RILL-R010 halts carry one. Probed at 0a3f5a6b | `halt` | Decision. Rules: `halt.error-id`. See: D-21, #681. |
| I-20 | Annotation argument values | The `annotation-arg` production: `identifier , ":" , literal`, with no spread | `annotation.values` and `annotation.spread` accept any expression and `...$d`, and the runtime agrees with them. Probed at 43a2995e | `annotation` | Amendment. Rules: `annotation.values`, `annotation.spread`. See: D-30, D-31. |
| I-21 | Characters on a frontmatter line | The `yaml-char` production allows letters, digits, and `: -_.[],'"` | `---`, `k: é 😀 @ # $ ! ;`, `---`, `1` returns `1`, and `frontmatter.test.ts` pins Unicode, `@`, `#`, `$`, and `!`. Probed at 43a2995e | `frontmatter` | Amendment. See: D-36. Pinned: `frontmatter.test.ts`. |
| I-22 | An operand that carries `any` | `equality.kind`: an `any` operand compared with a value of another kind yields false. `carried-type.element` gives an element of a `list(any)` the element type `any` | `1 => $x:any` then `$x == "a"`, `fn(x: any) { $x == "a" }` called with `1`, and `list[1, "a"] => $l:list(any)` then `$l -> seq({ $ == "a" })` each halt `#TYPE_MISMATCH` "Cannot compare number with string", catchable. No probed form makes an operand carry `any`. Probed at c611430c | `equality`, `carried-type`, `any` | Decision. Rules: `equality.kind`, `carried-type.element` (cited by `selection.property`, `carried-type.destruct`). With: I-36. After: #681. See: #690. |

## Values

Rules in the `values` chapter that disagree with another rule or leave a probed case unstated.
Probed at c611430c.

| Id | Inconsistency | One form | The other form | Concept | Affects |
|----|---------------|----------|----------------|---------|---------|
| I-23 | Kinds the value list omits | `value.kinds` lists every kind a value can have, with error code apart from atom | `range(0, 3).^type.signature` is `"iterator"`, and `iteration.source-kinds` names iterators. Hosts supply vectors. `#TIMEOUT.^type.signature` is `"atom"` | `value`, `iteration`, `error-code` | Decision. Rules: `value.kinds`, `iteration.source-kinds` (cited by `iteration.halt`). With: I-24, I-96. See: #687, I-95. |
| I-24 | A source that yields nothing | An empty list, string, dict, tuple, ordered, or map is vacant, so `list[] ?? 5` yields `5` (`vacancy.empty`) | `range(0, 0) ?? 5` yields the iterator, and a host stream with no chunks passes `??` unchanged. `.empty` on either halts RILL-R003, catchable. `vacancy.empty` names neither kind | `vacancy`, `iteration` | Decision. Rules: `vacancy.empty`. With: I-23, I-96. After: #681. |
| I-25 | A function and a later rebinding | `value.no-alias`: rebinding a variable does not change the value a function or collection holds. `equality.function` compares the values captured variables hold | `scope.late-binding`: `"a" => $x`, `fn { $x } => $f`, `list[$f] => $l`, `"b" => $x`, then `$l[0]()` yields `"b"`. Two functions built before and after the rebinding compare equal | `value`, `equality`, `scope` | Decision. Rules: `value.no-alias`, `equality.function`, `scope.late-binding` (cited by `invocation.bare-name`). See: D-20, I-45. |

## Type constructors

Rules in the `types/constructors` chapter that disagree with another rule or leave a probed case
unstated. Probed at 289206aa.

| Id | Inconsistency | One form | The other form | Concept | Affects |
|----|---------------|----------|----------------|---------|---------|
| I-26 | Dict method names as keys | `dict.key-spelling`: a dict type accepts every key spelling a literal accepts. `dict[len: 1]`, `dict["len": 1]`, `[len: 1]`, and `ordered[keys: 1]` halt RILL-R002, catchable, for each of `len`, `first`, `empty`, `eq`, `ne`, `keys`, `values`, `entries`, and `map["len": 1] -> dict` halts RILL-R036 | `dict(len: number)` and `ordered(len: number)` are types, and `dict[] -> dict(len: number = 1)` yields `dict[len: 1]`, a dict holding the key. Brand keys such as `__type` halt RILL-R002 in both the literal and the type | `dict`, `ordered`, `map`, `defaults` | Decision. Rules: `dict.key-spelling` (cited by `ordered.key-spelling`). After: #681. See: I-50. |
| I-28 | `.entries` on a dict whose values differ in type | `dict.entries-type`: values of type `V` give `list(tuple(string, V))` | `dict[a: 1, b: "x"].entries.^type.signature` is `"list(union(tuple(string, number), tuple(string, string)))"`, a union of tuples, not `list(tuple(string, union(number, string)))` | `dict`, `inference` | Decision. Rules: `dict.entries-type` (cited by `dict.entries.order`, `ordered.entries.order`). With: I-81. |
| I-29 | The halt for operands with no order | `dict.no-order`, `list.no-order`, `ordered.no-order`, `number.no-coercion`, and `string.cross-order` halt RILL-R002 | `tuple[1, 2] < tuple[1, 2, 0]`, `tuple[1, "a"] < tuple[1, 2]`, and `tuple[true] < tuple[false]` halt `#TYPE_MISMATCH`, catchable; `tuple[1] < list[2]` halts RILL-R002. `sort.incomparable` halts `#TYPE_MISMATCH` for the same pairs | `tuple`, `dict`, `list`, `sort` | Decision. Rules: `dict.no-order`, `list.no-order`, `ordered.no-order`, `number.no-coercion` (cited by `number.ge.operator`, `number.gt.operator`, `number.le.operator` and 1 more), `string.cross-order` (cited by `string.ge.operator`, `string.gt.operator`, `string.le.operator` and 1 more), `sort.incomparable`. With: I-80. After: #681. |
| I-30 | Extra arguments to a stream type | `list.argument-count` and `tuple.unnamed`: a second or named argument halts `#INVALID_INPUT`. `stream.slots` names only `stream(T):R` | `stream(number, string)` yields `stream(number):string`, and `stream(a: number)` yields `stream(number)`, the name dropped. `defaults.element` names `stream(number, string = "x")` as a form | `stream`, `list`, `defaults` | Decision. Rules: `list.argument-count`, `tuple.unnamed`, `stream.slots`, `defaults.element`. See: D-14. |
| I-31 | The printed form of a stream | `string.md` and `interpolation.printed` state a printed form for each collection; no rule states one for a stream | `$s -> string` and `"{$s}"` yield `type(stream)` for a stream from `fn(x):stream(string):number { $x -> yield ... }` | `stream`, `string`, `interpolation` | Decision. Rules: `interpolation.printed` (cited by `log.text`, `list.join.separator`, `conversion.no-string-form` and 2 more). With: I-08, I-40, I-91. |

## Type model

Rules in the `types/model` chapter that disagree with another rule, the grammar, or the runtime,
or leave a probed case unstated. Probed at 6cc38b29.

| Id | Inconsistency | One form | The other form | Concept | Affects |
|----|---------------|----------|----------------|---------|---------|
| I-32 | A non-type expression that starts with a type name inside an inner | `type-form.argument-literal`: a non-type expression inside an inner raises RILL-P001, as `list(1 + 1)` and `list("a")` do | `list(number + 1)` and `list(number -> :type)` halt RILL-P014 "Expected ',' or ')' in type argument list", which the `type-form` Errors table does not name | `type-form` | Amendment, agreed 2026-11-25: add RILL-P014 to `type-form.argument-literal` and the Errors table for an argument that starts as a type. Rules: `type-form.argument-literal`. See: D-33. |
| I-33 | Parentheses after a type name that takes no inner | `type-value.contexts`: a type form yields one type value in every position. `5 -> :string(number)` halts "string does not accept type arguments" | `5 -> :number()`, `5 => $x:number()`, `fn(x: number()) { $x }`, and `list(number())` accept `number()`, while `number()` as an expression halts RILL-R006 "Unknown function", catchable. `5 -> :any(number)` halts `#INVALID_INPUT`; `any(number)` halts RILL-R006 | `type-value`, `type-form`, `any` | Decision. Rules: `type-value.contexts`. After: #681. |
| I-35 | `??` after a chain that reads a missing property early | `introspection.fallback`: `??` supplies its right operand when the left side reads a property the type lacks | `number.inner ?? any` yields `any`, but `number.inner.inner ?? 3` and `number.inner.name ?? 3` halt RILL-R003. Dicts agree: `dict[a: dict[]].a.c ?? 3` yields `3`, and `dict[a: 1].b.c ?? 3` halts RILL-R009. Only a miss on the last read recovers | `introspection`, `vacancy` | Decision. Rules: `introspection.fallback`. |
| I-36 | The type a literal operand carries in an overlap check | `structural-typing.overlap-literal`: a literal type overlaps its scalar kind. `equality.closed-set` halts only when the union is all literals | With `"a" => $x:union("a", number)`, `$x == "b"` and `"b" == $x` halt `#TYPE_MISMATCH` "Cannot compare union(number, "a") with string", and so does `"b" => $s` then `$s == $x`. `"b" => $s:string` then `$s == $x` yields `false`. The operand acts as the literal `"b"`, but the message names `string` | `structural-typing`, `equality`, `carried-type` | Decision. Rules: `structural-typing.overlap-literal` (cited by `equality.closed-set`), `equality.closed-set` (cited by `atom.print`, `atom.membership`). With: I-22. |

## Scalar types

Rules in the `types/scalars` chapter that disagree with an equivalent form, or leave a probed case
unstated. Probed at c7ef8720.

| Id | Inconsistency | One form | The other form | Concept | Affects |
|----|---------------|----------|----------------|---------|---------|
| I-37 | Which ISO 8601 strings `datetime` accepts | `datetime.invalid`: a string that is not ISO 8601 halts `#INVALID_INPUT`. `datetime("2026-03-13T02:00Z")`, with no seconds, and `datetime("2026-03-13T02:00:00.5Z")` are accepted | `datetime("2026-03")` (reduced precision), `datetime("20260313")` (basic format), and `datetime("2026-03-13 02:00:00Z")` halt `#INVALID_INPUT`, though the first two are ISO 8601. No rule names the accepted subset | `datetime` | Decision. Rules: `datetime.invalid`. |
| I-40 | A string piped into a time type | `duration.from-pipe`: `"500ms" -> duration` parses as `duration("500ms")` does | `"2026-03-13" -> datetime` halts RILL-R036, though `datetime("2026-03-13")` parses. `datetime -> string` also halts (`string.from-datetime`), while `duration -> string` converts | `datetime`, `duration`, `string` | Decision. Rules: `duration.from-pipe` (cited by `conversion.scalar`), `string.from-datetime` (cited by `interpolation.printed`, `string.membership`, `conversion.no-string-time`). With: I-08, I-31, I-91. |

## Typing

Rules in the `types/typing` chapter that disagree with an equivalent form, or leave a probed case
unstated. Probed at c2fdd19f.

| Id | Inconsistency | One form | The other form | Concept | Affects |
|----|---------------|----------|----------------|---------|---------|
| I-41 | A bracket after a postfix assertion | After a type with arguments it indexes the asserted value: with `list[1] => $l`, `$l:list(number)[0]` yields `1` | After a bare kind it halts RILL-P001 "Expected type name", with or without a space: `$l:list[0]`, `$l:list [0]`, and `$l:?list [0]`. `($l:list)[0]` yields `1` | `assertion`, `declaration` | Decision. See: D-10. |
| I-43 | The carried type of a `??` right operand | `carried-type.fallback`: `a ?? b` yields the selected operand with its carried type. The left operand keeps it: with `1 => $x:union(string, number)`, `($x ?? 2).^type.signature` is `"union(number, string)"` | When `??` selects its right operand the type drops: with `dict[a: 1] => $d`, `($d.zz ?? $x).^type.signature` is `"number"`, and `($d.zz ?? $x) => $y` then `"a" => $y` halts RILL-R001 "locked as number". `declared-types.test.ts` "takes the own type for the ?? default branch" pins the drop | `carried-type`, `type-lock` | Decision. Rules: `carried-type.fallback` (cited by `vacancy.missing`). Pinned: `declared-types.test.ts`. |
| I-44 | Defaults from a union member, conversion against call | `defaults.hydration-union` and `defaults.hydration-tie`: hydration against a union takes the narrowest accepting member's defaults, ties broken by canonical order. A call does: with `$f` taking `union(dict(a: number, c: number = 7), dict(a: number, b: number = 9))`, `$f(dict[a: 1])` yields `dict[a: 1, b: 9]` | `conversion.union`: a value that has a member passes unchanged. `dict[a: 1] -> union(dict(a: number, b: number = 9), dict(a: number, c: number = 7))` yields `dict[a: 1]`, also as a field of a dict conversion. The `defaults` example fills only because `union.reduce` leaves one member | `defaults`, `conversion`, `union` | Decision. Rules: `defaults.hydration-union` (cited by `union.no-collection`), `defaults.hydration-tie` (cited by `union.no-collection`), `conversion.union` (cited by `union.no-collection`, `carried-type.equality`), `union.reduce` (cited by `structural-typing.accepts`). |

## Variables

Rules in the `variables` chapter that leave a probed case unstated. Probed at 9b5a9c67.

| Id | Inconsistency | One form | The other form | Concept | Affects |
|----|---------------|----------|----------------|---------|---------|
| I-45 | A capture into a parameter inside its body | `scope.parameter`: a parameter is bound in the function's own scope. `capture.rebind`: a capture into a variable bound in the same scope replaces it | `fn(x) { 2 => $x` then `$x } => $f`, then `$f(1)` halts RILL-R001 "Cannot reassign outer variable $x from child scope", catchable. `fn(x: number)` with `"a" => $x` halts the same way. The body acts as a child of the parameter scope, and `scope.child` does not say which scope a function body's parent is | `scope`, `capture`, `fn` | Decision. Rules: `scope.parameter`, `capture.rebind` (cited by `destruct.bind`, `scope.recursion`), `scope.child` (cited by `invocation.bare-name`, `interpolation.scope`). After: #681. See: D-20, I-25. |

## Expressions

Rules in the `expressions` chapter that leave a probed case unstated. Probed at 21eecdfb.

| Id | Inconsistency | One form | The other form | Concept | Affects |
|----|---------------|----------|----------------|---------|---------|
| I-46 | A tuple or ordered literal as a dispatch target | A list or dict literal is a target: `0 -> list[{ 5 }]` yields 5 (`dispatch.block-literal`), and `"a" -> dict[a: 1]` yields 1. A tuple or ordered held in a variable dispatches: `tuple[{ "t{$}" }] => $t` then `0 -> $t` yields `"t0"` (`dispatch.tuple`, `dispatch.block-held`) | `0 -> tuple[{ "t{$}" }]`, `1 -> tuple[0, 1]`, and `"a" -> ordered[a: 1]` halt RILL-P001 "Expected pipe target". The `pipe-target` production lists `list` and `dict` only | `dispatch`, `pipe-target` | Decision. Rules: `dispatch.block-literal`, `dispatch.tuple`, `dispatch.block-held` (cited by `code-block.each-time`, `code-block.assert-construct`). |
| I-102 | Selecting from an ordered by number | `selection.forms`: an ordered takes a string key only, and any other form halts | `access.ordered-key` allows a string or a number, `dispatch.path` says a number indexes an ordered, and `selection.index-integer` lists an ordered among index receivers. `ordered[a: 1][0]` yields 1. Probed at c8b0a744 | `selection`, `access`, `dispatch` | Decision. Rules: `selection.forms`, `access.ordered-key`, `dispatch.path`, `selection.index-integer`. Pinned: `expressions.test.ts`. |
| I-47 | A spread into a list of another element type | `spread.list-uniform`: the spread elements join the list's element type check, so `list[1, ...$strings]` halts as a mixed list literal does | `inference.literal-union`: a mixed list literal infers a union and does not halt. `list[1, "a"]` yields `list[1, "a"]`, and `list["a"] => $s` then `list[1, ...$s]` yields `list[1, "a"]`. The two rules disagree, so `spread.list-uniform` is uncited | `spread`, `inference` | Amendment. Rules: `spread.list-uniform`, `inference.literal-union` (cited by `carried-type.own-element`). |
| I-48 | Positional arguments before a dict spread | `spread.arg-positional`: positional arguments written beside a dict spread fill the parameters the spread leaves without a value. With `fn(a, b, c) { "{$a}{$b}{$c}" } => $f`, `$f(...dict[c: "y"], "x", "z")` yields `"xzy"` | `$f("x", "z", ...dict[b: "y"])` halts RILL-R001 "Duplicate binding for parameter 'b': already bound positionally", catchable: arguments before the spread fill `a` and `b` in order. "Beside" does not say before or after, so `spread.arg-positional` is uncited | `spread`, `invocation` | Decision. Rules: `spread.arg-positional`. After: #681. See: D-26. |

## Callables

Rules in the `callables` chapter that leave a probed case unstated. Probed at 97c5b292.

| Id | Inconsistency | One form | The other form | Concept | Affects |
|----|---------------|----------|----------------|---------|---------|
| I-49 | An empty function body | The `block` production requires one statement, and every other empty block halts at parse: `{ }`, `1 -> { }`, `seq({ })`, `true ? { } ! 1`, `guard { }`, and `dict[a: { }]` halt RILL-P004 "Empty blocks are not allowed" | `fn(x) { } => $f` and `fn { } => $f` parse. `$f(1)` halts RILL-R043 "Function body produced no value", which escapes `guard`. `code-block.test.ts` builds an empty block by hand because "the parser rejects an empty block" | `fn`, `code-block`, `statement` | Decision. With: I-57. |
| I-50 | Calling a value that is not a function | `5 => $n` then `$n()` halts RILL-R002 "'$n' is not callable", catchable. A held block whose result is not a function halts the same way: `dict[a: { 5 }] => $d` then `$d.a(3)` | `dict[a: 1] => $d` then `$d.a()` halts RILL-R007 "Unknown method: a on type dict", catchable | `invocation`, `selection` | Decision. After: #689, #681. See: I-26. |
| I-51 | A call suffix after a method | `$mk(1)(2)` calls the result. `list[fn(x) { $x * 10 }] => $l` then `$l.at(0)(3)` yields 30, and `$l[0](3)` and `$d["a"](3)` call too | `$l -> .at(0)(3)` yields 3, and `list[7, 8] -> .at(0)(99)` yields 99: the `(3)` starts a second statement on the line (`statement.same-line`), while `list[7, 8] => $l` then `$l.at(0)(99)` halts RILL-R002 | `invocation`, `pipe-target`, `statement` | Decision. Rules: `statement.same-line`. With: I-71. See: I-62. |
| I-52 | A type suffix on an annotation presence test | The `annotation-existence` production and the `annotation-access` Syntax: `".?" , "^" , identifier`, with no `&` | `^(a: 1) fn(x) { $x } => $f` then `$f.?^a&number` yields `true`, `$f.?^a&string` and `$f.?^z&number` yield `false`, as `existence-check` allows for `.?name&T` (`existence`). `annotations.test.ts` pins it | `annotation-access`, `existence` | Amendment. Pinned: `annotations.test.ts`. |

## Control flow

Rules in the `control-flow` chapter that leave a probed case unstated. Probed at 23491968.

| Id | Inconsistency | One form | The other form | Concept | Affects |
|----|---------------|----------|----------------|---------|---------|
| I-53 | Which body `return` ends | `break.return-body`: `return` ends the innermost code block, and a construct body is a code block (`code-block.construct`). A pipe target block and a head block end: `1 -> { ($ + 1) -> return } => $x` then `"after {$x}"` yields `"after 2"`, and `fn { { "a" -> return }` then `"after" }` yields `"after"` | A `while` or `do` body, a conditional branch block, and a `guard`, `retry`, `timeout`, or `pass` body pass `return` on. `0 -> while ($ < 3) do { ($ + 1) -> return }` then `"after"` yields 1 and ends the script. `fn { true ? { "a" -> return } ! 1` then `"after" }` yields `"a"`. `break.not-halt` names only `guard`, `retry`, and `pass`, so `break.return-body` is uncited | `break`, `code-block`, `loop`, `conditional` | Decision. Rules: `break.return-body` (cited by `code-block.each-time`), `code-block.construct` (cited by `conditional.block`), `break.not-halt` (cited by `guard.signals`). With: I-09. See: #686. |
| I-55 | A bare `break` with no `$` bound | `break.unsupported`: `break` outside any loop halts RILL-R002, uncatchable. `1 -> break` halts RILL-R002 "break not supported in script" and escapes `guard` | `break` and `true ? break ! 1` at the top level halt RILL-R005 "Undefined variable: $", which `guard` catches: the read of `$` fails before the loop check. `break.unsupported` is uncited | `break` | Decision. Rules: `break.unsupported` (cited by `chain.empty`, `fan.options-unknown`, `filter.options` and 2 more). After: D-17, #681. |
| I-56 | A halt in an async `pass` body | `pass.halts`: a halt in a `pass` body propagates unless `ignore_halts` is true | `5 -> pass(async: true) { 1 / 0 }` yields 5. `pass-async.test.ts` pins that the halt rejects the in-flight promise the host awaits at `dispose()`, so it never reaches the script. `pass.async` does not say where the halt goes, so `pass.halts` is uncited | `pass` | Decision. Rules: `pass.halts`, `pass.async`. Pinned: `pass-async.test.ts`. |
| I-57 | An empty `pass` body | Every other empty block halts RILL-P004 "Empty blocks are not allowed" (see the Callables row on an empty function body) | `5 -> pass { }` parses and yields 5 | `pass`, `code-block` | Decision. With: I-49. |
| I-58 | `timeout` with no parentheses | `construct-options.none`: an empty `keyword()` means the same as the form without parentheses, and the rule lists `timeout` | `timeout() { 1 }` yields 1, but `timeout { 1 }` halts RILL-R006 "Unknown function: timeout", catchable: `construct-options.timeout-context` keeps a `timeout` with no `(` an ordinary name, so no form without parentheses exists | `construct-options` | Amendment. Rules: `construct-options.none`, `construct-options.timeout-context` (cited by `construct-options.timeout-idle-expiry`). After: #681. Pinned: `construct-options.test.ts`. |
| I-101 | Where `yield` is allowed | `break.unsupported`: `break` outside any loop halts RILL-R002, uncatchable | `1 -> yield` and `fn() { 1 -> yield }` are parse errors, RILL-P006 "'yield' is only valid inside a stream function". The `chain-terminator` production lists `yield`, and no rule states what it does or where it may stand. Probed at c8b0a744 | `break`, `stream` | Decision. Rules: `break.unsupported`. See: I-55. |

## Collections

Rules in the `collections` chapter that leave a probed case unstated. Probed at 5d3bb63f, with a
host function `tick` that counts its calls.

| Id | Inconsistency | One form | The other form | Concept | Affects |
|----|---------------|----------|----------------|---------|---------|
| I-59 | An over-limit iterator source cut short by `break` | `iteration.sequential-limit`: `seq`, `fold`, and `acc` halt RILL-R010 when the source holds more than 10,000 elements, whatever its kind | `seq` and `acc` read an iterator or stream one element per call. `range(0, 20000) -> seq({ ($ == 3) ? break` then `$ })` yields `list[0, 1, 2]`, and `acc` with the same body yields `list[0, 1, 3]`; a 10,001-chunk stream does the same | `iteration` | Decision. Rules: `iteration.sequential-limit`. With: I-60. After: #681, #686. See: I-76. |
| I-60 | When an over-limit iterator halts | `fold` threads its accumulator as `acc` does (`acc.threading`) | `range(0, 20000) -> acc(0, { tick($) + $@ })` and `seq({ tick($) })` make 10,000 calls, then halt RILL-R010. `fold(0, { tick($) })`, `fan`, `filter`, and `sort` read the whole iterator first, make 0 calls, and halt RILL-R010. An over-limit list, tuple, or string makes 0 calls in every operator | `iteration`, `fold`, `acc` | Decision. Rules: `acc.threading`. With: I-59. After: #681, #686. |
| I-61 | Overlapping `sort` key calls | `fan` and `filter` overlap their calls and take a `concurrency` option to cap them (`fan.concurrent`, `filter.options`) | `list[30, 10, 20] -> sort({ wait($) })`, with `wait` a host function that sleeps `$` ms, has 3 calls in flight at once. `sort({ $ }, dict[concurrency: 1])` halts RILL-R045, so nothing caps them. No rule says whether `sort` key calls overlap | `sort`, `fan` | Decision. Rules: `fan.concurrent` (cited by `filter.options`), `filter.options`. |

## Line continuation

Forms that read alike continue across a line ending in some places and not others. Probed at
43a2995e.

| Id | Inconsistency | One form | The other form | Concept | Affects |
|----|---------------|----------|----------------|---------|---------|
| I-62 | A leading `.name` or `:type` | After a variable, a value literal, a grouped expression, or a member access it continues: `list[1, 2]` then `.len` yields `2`, and `5` then `:?number` yields `true`, both pinned by `whitespace-continuations.test.ts` and `statement-boundaries.test.ts` | After a `fn` literal both halt RILL-P001, and `fn(x) { $x }` then `.len` is pinned as two statements. After `-> number` `.^type` halts RILL-P001. After `-> { $ }` `.len` starts a statement and `:string` halts RILL-P001. After `true ? "ab" ! "c"`, `.len` joins the else branch and the result is `"ab"` | `statement`, `selection`, `assertion` | Decision. With: I-63, I-64, I-65, I-66. See: I-51. Pinned: `whitespace-continuations.test.ts`, `statement-boundaries.test.ts`. |
| I-63 | A trailing `.` | After a variable or a pipe target it continues: `$d.` then `a` yields `1`, and `"hello" -> .` then `upper` is pinned by `whitespace-continuations.test.ts` | After a literal it halts RILL-P001: `"ab".` then `len`, and `dict[a: 1].` then `a` | `statement`, `selection` | Decision. With: I-62, I-64, I-65, I-66. Pinned: `whitespace-continuations.test.ts`. |
| I-64 | A leading `.?` | After a variable or an index it continues: `$d` then `.?a` yields `true` | After a literal it halts RILL-P001: `"ab"` then `.?len`, and `dict[a: 1]` then `.?a`. A leading `.name` continues after both | `statement`, `existence` | Decision. With: I-62, I-63, I-65, I-66. |
| I-65 | `.!` and `.?` across a line ending | A trailing `.!` continues: `$d.!` then `a` reads `$d.!a`. A leading `.?` continues after a variable | A leading `.!` halts RILL-P001: `$d` then `.!a`, and `5` then `.!`. A trailing `.?` does not continue: `$d.?` then `a` calls `a` and halts RILL-R006 | `statement`, `existence` | Decision. With: I-62, I-63, I-64, I-66. |
| I-66 | A trailing `??` | Every other binary operator continues: `1 +` then `2` yields `3` (`statement.trailing-operator`) | `1 ??` then `2` halts RILL-P001 "Unexpected token: newline", also inside `(...)` | `statement` | Decision. Rules: `statement.trailing-operator`. With: I-62, I-63, I-64, I-65. |
| I-67 | A leading binary operator inside brackets | At the top level of a statement it halts RILL-P001 (`statement.leading-operator`) | Inside `(...)` or `[...]` it halts RILL-P005: `(1` then `+ 2)`, `(true` then `&& false)`, and `dict[a: 1` then `+ 1]` | `statement` | Decision. Rules: `statement.leading-operator` (cited by `statement.variables`). With: I-13. |

## Annotation and frontmatter forms

Probed at 43a2995e.

| Id | Inconsistency | One form | The other form | Concept | Affects |
|----|---------------|----------|----------------|---------|---------|
| I-69 | Where `^(limit: N)` is rejected | `annotation.limit-in-call`: before a function argument it halts RILL-R081 | It halts RILL-R081 before any annotated expression: a dict entry, a list element, and a conditional branch. At statement level `^(limit: 5) fn(x) { $x } => $f` is accepted and `$f.^limit` is `5` | `annotation` | Decision. Rules: `annotation.limit-in-call`. See: D-12. |

## Errors

Probed at e7d4d0cd.

| Id | Inconsistency | Evidence | Concept | Affects |
|----|---------------|----------|---------|---------|
| I-71 | What may follow the keyword on its line | `5 -> assert ($ > 3) 42` yields 42, a second statement (`statement.same-line`). `"m" => $m` then `5 -> assert ($ > 9) $m` halts RILL-R015 "Assertion failed" and drops `$m`. `error 42`, `error $m`, and `error ("a" -> .upper)` are rejected with RILL-P004, and a locked test pins it | `assert`, `error`, `statement` | Decision. Rules: `statement.same-line`. With: I-51. Pinned: a locked test for `error`. |
| I-72 | A status field no rule names | `5 => $v` then `$v.!foo` yields `""`, and so does `.!foo` on an invalid value. `status-probe` takes any identifier, and `invalid-value.probe` names five fields | `invalid-value` | Decision. Rules: `invalid-value.probe`. |
| I-74 | What a trace frame's origin is called | `guard { 1 / 0 }` starts its trace with `kind: "host"`, `fn: "evaluateArithmetic"`, though no host function ran. `guard { 1 == "a" }` starts with `kind: "type"`. No rule names the origin kinds or fields | `invalid-value` | Decision. |
| I-99 | Content failures no probe can rule out | Under `halt.probe-rule` a halt with a probe is not catchable, so each content failure needs one. The conversion probe `=?type` (`conversion-probe`) covers a string that does not parse as a number, duration, or atom name, and a value with no string form. Three gaps remain. A regex pattern: `regex`, `.is_match`, `.match`, `.replace`, and `.replace_all` halt `#INVALID_INPUT` on an invalid pattern (5 rows, `regex.invalid`), and `.is_match` needs a valid pattern itself. `json` on a value holding a kind JSON does not carry (`json.unsupported`). A datetime string: `"2026-03-13" -> datetime` halts RILL-R036, so `=?datetime` is false for every string until I-40 is decided. Open inside #682, deferred as glyph cleanup: a message for `5 ==?number`, which parses as `==` then a piped conditional, and a spacing check for a postfix `$x =?number`, which reads as assignment. Deferred, and independent of #681: whether probes read better to a generator as words than as sigils. Probed at 9d0bab66 | `conversion-probe`, `regex`, `json`, `datetime` | Decision. Rules: `regex.invalid`, `json.unsupported`, `halt.probe-rule`. After: I-40. See: I-37, I-92. |

## Limits

Probed at 93e55c14.

| Id | Inconsistency | Evidence | Concept | Affects |
|----|---------------|----------|---------|---------|
| I-75 | Which calls the host timeout bounds | With a host timeout of 30 ms, `range(0, 9000) -> fold(0, { $@ + $ })` halts RILL-R012 "Function 'fold' timed out after 30ms", and `seq` and `take` halt the same way. A `while` loop of 9,999 runs, a script function running 154 ms, and `"a" -> .repeat(100000000)` complete. `fold`, `seq`, and `take` are written as operators (`iteration`), while the host timeout is stated for host function calls (`host-timeout.expiry`) | `host-timeout`, `iteration` | Decision. Rules: `host-timeout.expiry` (cited by `host-timeout.script-function`). See: D-02, D-11. |
| I-76 | Slicing functions that read an iterator in full | `take` and `skip` read an iterator one step at a time (`slicing-limit.step-walk`), so `iterate(0, { $ + 1 }) -> take(5)` returns. `iterate(0, { $ + 1 }) -> stop_when({ $ > 5 })` and `start_when({ $ > 5 }) -> take(2)` halt RILL-R010 "Iterator expansion exceeded 10000 iterations", uncatchable: they read the whole source before testing, so neither can bound an unbounded iterator | `slicing-limit`, `iteration` | Decision. Rules: `slicing-limit.step-walk` (cited by `skip.negative`, `take.negative`, `slicing-limit.list-source`). With: I-90. After: #681, #685. See: D-19, I-59. |

## Host boundary

Probed at da098e5d.

| Id | Inconsistency | Evidence | Concept | Affects |
|----|---------------|----------|---------|---------|
| I-77 | The resource a computed identifier passes | `use.static-id` rejects an empty resource with RILL-P021 and limits a static resource to dotted identifiers. A computed or variable identifier passes any text after the first `:` (`use.scheme`): `use<("host:")>` calls the resolver with an empty resource, and `use<("host:a b")>` and `use<("host:echo:x")>` pass `a b` and `echo:x`. `use<(":str")>` halts RILL-R054 for the scheme `''`. No rule says whether a computed resource takes the static shape | `use` | Decision. Rules: `use.static-id`, `use.scheme`. With: I-16. |
| I-78 | A host function that throws | A resolver that throws halts RILL-R056, catchable (`use.resolver-failure`). A host function that throws yields an invalid value instead: with `boom()` throwing a JavaScript `Error`, `boom()` as the last statement returns, and `boom() => $v` then `$v.!code` yields `#R999`. `invalid-value.origin` names only a host function that invalidates its result, and no rule states what a throw yields | `use`, `invalid-value` | Decision. Rules: `use.resolver-failure`, `invalid-value.origin`. After: #687. |
| I-79 | A host invalidation code outside the core error set | A host function calling `ctx.invalidate` with the code `MY_CODE`, or with the reserved `ok`, halts RILL-R084 "cannot invalidate with code ...: not a core error code", and the halt escapes `guard`. `error-code.carried` states the set; no rule states which of its codes a host may use | `invalid-value`, `error-code` | Decision. Settled by #681: the halt escaping `guard` is correct; the rest is open. After: #687, #681. |

## Built-ins

Found while writing the `builtins` chapter. Probed at 36149582.

| Id | Inconsistency | Rule says | Runtime does | Concept | Affects |
|----|---------------|-----------|--------------|---------|---------|
| I-80 | `.lt`, `.gt`, `.le`, `.ge` on a kind that does not register them | `method.wrong-kind`: a method another kind defines halts RILL-R003 on a receiver that lacks it | Every kind falls back to the comparison: `true.lt(false)`, `list[1].lt(list[2])`, `dict[a: 1].lt(1)`, and `#a.lt(#b)` halt catchable RILL-R002 "Cannot compare … using .lt". `tuple[1].lt(tuple[2])` yields `true`, matching `tuple.order`. Locked tests in `methods.test.ts` pin RILL-R002 for bool and dict | `method`, `bool`, `tuple`, `number` | Decision. Rules: `method.wrong-kind` (cited by `method.arguments`), `tuple.order` (cited by `operator.ordering`). With: I-29. After: #681. See: D-22, D-23. Pinned: `methods.test.ts`. |
| I-81 | `.entries` type when values differ in type | `dict.entries-type`: `list(tuple(string, V))` with V the values' type | `dict[b: 1, a: "x"] -> .entries -> .^type -> .signature`, and the same on an ordered, yield `list(union(tuple(string, number), tuple(string, string)))`, as `inference.union-element` gives for a built list | `dict`, `inference`, `dict.entries`, `ordered.entries` | Decision. Rules: `dict.entries-type` (cited by `dict.entries.order`, `ordered.entries.order`), `inference.union-element` (cited by `dict.values.order`, `ordered.values.order`). With: I-28. |
| I-82 | A host function that builds an empty vector | No rule says whether a vector may have 0 components | A host function calling `createVector(new Float32Array([]), "m")` halts RILL-R074, and the halt escapes `guard { mk() }`. One returning `{__rill_vector: true, data: new Float32Array([]), model: "m"}` passes: it prints `vector(m, 0d)`, `.dimensions` is 0, `.norm` is 0 | `vector-operand`, `use` | Decision. Settled by #681: the halt escaping `guard` is correct; the rest is open. After: #681. |
| I-83 | An offset that is not a whole number of minutes | `datetime-calendar.offset` reads the fields h hours ahead of UTC; `datetime.iso.suffix` states the suffix only for whole-minute offsets | From `datetime("2026-03-13T23:30:00Z")`, `.iso(0.001)` yields `2026-03-13T23:30:03.600+00:00`: the fields move 3.6 s while the suffix rounds to `+00:00`, and `datetime($)` reads it back as a different instant. `.iso(0.01)` yields `...23:30:36+00:01`, and `.iso(-0.001)` prints a `-00:00` suffix | `datetime-calendar`, `datetime.iso` | Decision. Rules: `datetime-calendar.offset` (cited by `datetime.date.format`, `datetime.iso.format`, `datetime.time.format`), `datetime.iso.suffix`. With: I-84, I-85. |
| I-84 | The offset range differs by formatter | `datetime.iso.offset-range`: an offset of 24 hours or more halts `#INVALID_INPUT` | From `2026-03-13T23:30:00Z`, `.date(30)` yields `2026-03-15`, `.time(100)` yields `03:30:00`, and `.date(1000000)` yields `2140-04-11`. With host `timezone: 30`, `.local_date` and `.local_time` return while `.local_iso` halts | `datetime.date`, `datetime.time`, `datetime.iso` | Decision. Rules: `datetime.iso.offset-range` (cited by `datetime-calendar.year-text`, `datetime.local_iso.offset`). With: I-83, I-85. |
| I-85 | Formatting past the datetime range | `datetime-calendar.offset` covers only a shifted instant within `value-size.datetime` | `datetime("+275760-09-13T00:00:00Z") -> .iso(1)` yields `+000NaN-NaN-NaNTNaN:NaN:NaN+01:00`, `.date(1)` yields `+000NaN-NaN-NaN`, and `datetime("-271821-04-20T00:00:00Z") -> .time(-1)` yields `NaN:NaN:NaN`. `.local_iso` under host `timezone: 2` does the same | `datetime-calendar` | Decision. Rules: `datetime-calendar.offset` (cited by `datetime.date.format`, `datetime.iso.format`, `datetime.time.format`), `value-size.datetime` (cited by `datetime-calendar.gregorian`, `datetime-calendar.offset`, `datetime.add.type`). With: I-83, I-84. See: D-03. |
| I-100 | Details of real arrival time | `sample.interval` divides time into intervals and does not say when the first starts; `sample.interval` and `batch.idle-flush` cover nonzero durations only | At b84c0915, on a host stream yielding 1, 2, 3, `sample(duration("0ms"))` yields `list[3]`, while `debounce` and `throttle` with `0ms` yield `list[1, 2, 3]` (`debounce.zero`, `throttle.zero`). No rule says whether a host's fixed `nowMs`, which fixes `now()`, also fixes arrival | `time-domain`, `sample`, `batch` | Decision. Rules: `sample.interval`, `batch.idle-flush`, `time-domain.arrival` (cited by `debounce.quiet`, `throttle.interval`, `sample.interval`, `batch.idle-flush`). After: #685. |
| I-90 | More functions read an unbounded iterator in full | The Limits row "Slicing functions that read an iterator in full" | On `iterate(0, { $ + 1 })`, `cycle -> take(3)`, `batch(2)`, `window(2)`, `debounce`, `throttle`, and `sample` halt RILL-R010 "Iterator expansion exceeded 10000 iterations", uncatchable. `skip(3)` halts RILL-R010 "iterate: iteration exceeded 10000 limit", uncatchable | `cycle`, `batch`, `window`, `time-domain`, `slicing-limit` | Decision. With: I-76. After: #681, #685. |
| I-91 | `log` of a value with no printed form | `conversion.no-string-form`: a function or an iterator has no string form, so `"{$f}"` halts RILL-R036; `log.text` passes the interpolated text | `log(fn(x) { $x })` passes `type(fn)`, `log(range(0, 3))` `type(iterator)`, a host stream `type(stream)`, a vector `vector(x, 2d)` | `log` | Decision. Rules: `conversion.no-string-form` (cited by `log.immediate`, `interpolation.printed`), `log.text`. With: I-08, I-31, I-40. |
| I-92 | `json` of an atom, datetime, or duration differs by depth | No rule | Alone: `json(#x)` is `"x"`, `json(datetime("2026-03-13"))` is `"2026-03-13T00:00:00.000Z"`, `json(duration(...dict[ms: 1500]))` is `1500`, `json(duration("1mo3h"))` is `{"months":1,"ms":10800000}`. In a list: `[{"__rill_atom":true,"atom":{"__rill_atom":true,"name":"x"}}]`, `[{"__rill_datetime":true,"unix":1773360000000}]`, `[{"__rill_duration":true,"months":0,"ms":1500}]` | `json` | Decision. See: D-25, I-04, I-93, D-39. |
| I-93 | `json` dict member order | `iteration.dict` and dict printing order keys ascending; `equality.keyed` makes `dict[b: 1, a: 2] == dict[a: 2, b: 1]` | `json(dict[b: 1, a: 2])` is `{"b":1,"a":2}` and `json(dict[a: 2, b: 1])` is `{"a":2,"b":1}`, so equal dicts serialize differently | `json` | Decision. Rules: `iteration.dict` (cited by `dict.entries.order`, `dict.first.iterator`, `dict.keys.order` and 3 more), `equality.keyed`. See: I-92, D-39. |
| I-95 | `enumerate` sources | `iteration.source-kinds` accepts tuple, string, ordered, map, iterator, stream | `enumerate` takes `union(list, dict)`: `enumerate(tuple[1, 2])`, `enumerate(ordered[a: 1])`, `enumerate("ab")`, `enumerate(map["a": 1])`, and `enumerate(range(0, 3))` halt RILL-R001, uncatchable | `enumerate` | Decision. Rules: `iteration.source-kinds` (cited by `iteration.halt`). After: #690, #681. See: I-23. |
| I-96 | The iterator protocol has no owner | `iteration.iterator`: an iterator yields each value until it reports done; no rule names how a script reads one step | `string.first`, `list.first`, `range`, and `repeat` yield iterators that tests read through `.value` and `.done`. `"ab" -> .first -> .next -> .value` halts RILL-R003 "Method .value not available on callable (invoke with -> $() first)", and `"ab" -> .first -> .next -> $() -> .value` halts RILL-R002 "Cannot invoke non-function value" | `iteration`, `string.first`, `list.first`, `range`, `repeat` | Decision. Rules: `iteration.iterator` (cited by `range.lazy`, `repeat.lazy`). With: I-23, I-24. See: D-13. |
