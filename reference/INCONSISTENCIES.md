# Known inconsistencies

*Observed disagreements in the reference, collected before anyone decides them.*

Each row is a disagreement between two built rules, or between a rule and the runtime. A row is a
candidate for a decision, never a rule. `pnpm ref lint` and `pnpm ref check` do not treat this file as a concept.

[#670](https://github.com/rcrsr/rill/issues/670) reviews every concept file, and slice 20 decided every
row collected so far. 0.24.0 does not ship until it closes.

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
2. File the issue that records the decision. While the audit is open, make it a sub-issue of
   [#683](https://github.com/rcrsr/rill/issues/683) and add it to the "Order of work" table there.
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
| [#683](https://github.com/rcrsr/rill/issues/683) | The order of every decision and defect below; each issue is a sub-issue of it, and it closes when they all close | All |
| [#681](https://github.com/rcrsr/rill/issues/681) | A halt is catchable only when no probe could have ruled it out; step, depth, and in-flight limits and host contract violations always escape `guard` | Decided I-98, I-97, I-07, now removed; the rules are `halt.probe-rule`, `halt.limit-fatal`, `halt.host-contract`, and `halt.world-failure`. Sets the direction of D-01, D-05, D-16, D-22, D-28, D-37, D-38, and of every row whose `Affects` says `After: #681` |
| [#682](https://github.com/rcrsr/rill/issues/682) | A conversion probe, `=?type` | Decided the conversion part of I-99; the rules are in `conversion-probe`. The regex and `json` probes in I-99 are not filed |
| [#685](https://github.com/rcrsr/rill/issues/685) | `debounce`, `throttle`, `sample`, and `idle_flush` measure real arrival time | Decided I-89, now removed; the rules are `time-domain.arrival`, `debounce.quiet`, `throttle.interval`, `sample.interval`, and `batch.idle-flush`. Removed the time-domain part of D-02. I-100, the details left open, is decided there too |
| [#686](https://github.com/rcrsr/rill/issues/686) | `break` stops at the function call boundary and halts RILL-R002 | Decided I-54, now removed; the rule is `break.function` |
| [#687](https://github.com/rcrsr/rill/issues/687) | The core error set holds every code a runtime halt or an invalid value can carry, and no other atom | Decided I-73, now removed; the rule is `error-code.carried`. Also records I-79 |
| [#688](https://github.com/rcrsr/rill/issues/688) | A datetime holds whole milliseconds; `unix:` and `.add` halt `#INVALID_INPUT` on a fraction | Decided I-38 and I-86, now removed; the rules are `datetime.whole-ms` and `datetime.add.whole-ms`. Unblocks D-24 |
| [#689](https://github.com/rcrsr/rill/issues/689) | An unknown `.name` halts RILL-R007 in every form; RILL-R003 is for a method of another kind | Decided I-12, now removed; the rule is `method.name-form`, which replaces `selection.no-name` and `selection.map-name` when built. Also records I-50 |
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
| [#701](https://github.com/rcrsr/rill/issues/701) | A construct with no `$` bound reads a missing value instead of halting RILL-R005 | D-17, I-55 |
| [#702](https://github.com/rcrsr/rill/issues/702) | An invalid value used as a condition hides the halt it holds | D-18, I-11 |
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
| [#723](https://github.com/rcrsr/rill/issues/723) | Only a call runs a function read from a collection; property functions and `self` are removed | I-01, I-02, I-03, I-04, I-05, I-06 |
| [#724](https://github.com/rcrsr/rill/issues/724) | Positional arguments beside a dict spread always bind first | I-48 |
| [#725](https://github.com/rcrsr/rill/issues/725) | Pipe targets: tuple and ordered literals, a call on a method result, and text after `assert` | I-46, I-51, I-71 |
| [#726](https://github.com/rcrsr/rill/issues/726) | A datetime converts to and from a string, and printing matches conversion | I-08, I-31, I-40, I-91 |
| [#727](https://github.com/rcrsr/rill/issues/727) | Datetime formatting accepts bad offsets and prints wrong text | I-83, I-84, I-85, I-37 |
| [#728](https://github.com/rcrsr/rill/issues/728) | `json` writes scalars alike at every depth and orders dict keys | I-92, I-93 |
| [#729](https://github.com/rcrsr/rill/issues/729) | Empty bodies, unclosed openers, and a lone carriage return are rejected in one way | I-49, I-57, I-13, I-67, I-14 |
| [#730](https://github.com/rcrsr/rill/issues/730) | Member, type, and `??` forms continue across a line ending by one rule | I-62, I-63, I-64, I-65, I-66 |
| [#731](https://github.com/rcrsr/rill/issues/731) | A malformed `use<>` identifier halts with one of three ids, and an empty resource halts | I-16, I-77 |
| [#732](https://github.com/rcrsr/rill/issues/732) | Type arguments and brackets that mean nothing are rejected | I-30, I-33, I-41, I-26 |
| [#733](https://github.com/rcrsr/rill/issues/733) | The right operand of `??` loses its declared type | I-43 |
| [#734](https://github.com/rcrsr/rill/issues/734) | A conversion into a union fills the chosen member's defaults | I-44 |
| [#735](https://github.com/rcrsr/rill/issues/735) | A function body cannot rebind its own parameter | I-45 |
| [#736](https://github.com/rcrsr/rill/issues/736) | `sort` takes the options `fan` and `filter` take | I-61 |
| [#737](https://github.com/rcrsr/rill/issues/737) | `fold`, `stop_when`, and `cycle` read an iterator only as far as they need | I-59, I-60, I-76, I-90 |
| [#738](https://github.com/rcrsr/rill/issues/738) | `^(limit: N)` is an ordinary annotation on a function in every position | I-69 |
| [#739](https://github.com/rcrsr/rill/issues/739) | The host timeout bounds host functions, not built-ins | I-75 |
| [#740](https://github.com/rcrsr/rill/issues/740) | A host function that throws halts, and `guard` catches it | I-78 |
| [#741](https://github.com/rcrsr/rill/issues/741) | An empty vector is rejected however the host builds it | I-82 |
| [#742](https://github.com/rcrsr/rill/issues/742) | `enumerate` accepts every iteration source | I-95 |
| [#743](https://github.com/rcrsr/rill/issues/743) | Every runtime halt carries an error id | I-17 |
| [#744](https://github.com/rcrsr/rill/issues/744) | Operands with no order halt RILL-R002 everywhere | I-29, I-80 |
| [#745](https://github.com/rcrsr/rill/issues/745) | An unknown status field is rejected, and trace frames name their real origin | I-72, I-74 |
| [#746](https://github.com/rcrsr/rill/issues/746) | Reference amendments from the audit: rules that match the runtime | I-09, I-37, I-53, I-23, I-24, I-96, I-35, I-99, I-20, I-21, I-22, I-36, I-25, I-28, I-81, I-32, I-47, I-52, I-56, I-58, I-101, I-102 |

## Open rows

None. Every row is decided. The next unused id is I-103.
