---
id: dispatch
title: Dispatch
status: normative
since: 0.24.0
issues: [723]
grammar: []
errors: [RILL-R002]
depends: [selection, dict, ordered, list, tuple, map, fn]
tests: [dict-dispatch.test.ts, list-dispatch.test.ts, hierarchical-dispatch.test.ts, unified-dispatch.test.ts, map-selection.test.ts]
---

# Dispatch

A dispatch pipe `sel -> $c` selects an element of a collection and runs it when it is a held block.

## Evaluation

r[dispatch.select] A pipe into a collection selects
For a valid selector, `sel -> $c` MUST select as `$c[sel]` does, on a dict and a list.

r[dispatch.tuple] A pipe into a tuple selects by index
`sel -> $t` MUST select as `$t[sel]` does, for a tuple `$t`.

r[dispatch.ordered] A pipe into an ordered selects by key
`sel -> $o` MUST select as `$o[sel]` does, for an ordered `$o`.

r[dispatch.path] A list piped into nested collections descends one level per element
`list["a", "b"] -> $d` MUST select `"a"` in `$d`, then `"b"` in that result. Each step MUST select as `[k]` does on that receiver, so a number indexes an ordered value or a tuple, and a key the receiver rejects halts with the bracket read's message.

r[dispatch.empty-path] An empty path selects nothing
`list[] -> $d` MUST yield `$d` unchanged.

r[dispatch.miss-message] A dispatch miss reads as the bracket read's
A missing key in `k -> $d`, in a dispatch table `k -> dict[...]`, and in a hierarchical step MUST halt with the error id and message `$d[k]` raises for the same miss on the same receiver: RILL-R009 `Undefined dict key: k` on a dict, `Undefined ordered key: k` on an ordered, and `{Kind} index out of bounds: n` on a list, tuple, or ordered. `??` recovers each genuine miss.

r[dispatch.multi-key] A dict entry MAY list several keys
`dict[["a", "b"]: v]` MUST yield `v` for the selector `"a"` and for `"b"`.

r[dispatch.multi-key-string] A multi-key list holds strings
Every element of a multi-key list MUST be a string, in a dict literal, an ordered literal, and a dispatch table. Any other element, or an empty list, MUST halt with RILL-R002 naming its type, because a number such as `0.50` evaluates before it is a key and loses its spelling. A dispatch table MUST validate the key list of every entry before it matches, so a malformed table halts whatever the input and whichever entry would match, and before the selector type is checked.

r[dispatch.block] A selected block runs with the key bound
A block held by a dict entry MUST run with `$` bound to the selector.

r[dispatch.block-list] A block in a list variable runs with the index bound
`0 -> $l` MUST run a block held at index 0 of the list `$l`, with `$` bound to 0.

r[dispatch.block-literal] A block in a list literal target runs
`0 -> list[{ 5 }]` MUST run the block and yield 5.

r[dispatch.block-held] A block held by a tuple or an ordered runs
Selecting a held block from a tuple or an ordered MUST run it, with `$` bound to the selector.

r[dispatch.fn] A selected function is returned
A function selected by key or index MUST be returned and MUST NOT be called, except a host
property function, which `selection.property` runs.

r[dispatch.fn-uncalled] A selected function is never called {pending #723}
Every selecting form that selects a function MUST return it uncalled, a host function included, and
MUST NOT pass it the collection.

r[dispatch.map-block] A block held by a map runs on selection
A block held by a map entry MUST run with `$` bound to the key.

## Errors

| Condition | Error | Catchable |
|-----------|-------|-----------|
| A non-number piped into a list | RILL-R002 | Yes |
| A multi-key list element is not a string | RILL-R002 | Yes |

## Examples

```rill
list["a", "b"] -> dict[a: dict[b: { "got {$}" }]]
# Result: "got b"
```

```rill
"b" -> dict[["a", "b"]: 1]
# Result: 1
```

```rill
list[{ "got {$}" }] => $l
0 -> $l
# Result: "got 0"
```

```rill
tuple["a", "b"] => $t
1 -> $t
# Result: "b"
```

## Notes

`0 -> list[{ 5 }]` yields the block uncalled on 0.23.0, `0 -> tuple[{ 5 }]` fails to parse, and
`fn` values do not parse inside a dict literal. A multi-key entry also parses as `list["a", "b"]: v`.

On 0.23.0 `$l.("a")` on a list halts RILL-R003 where `"a" -> $l` halts RILL-R002. The
parenthesized form is removed in 0.24.0 (#607), and `$l["a"]` halts RILL-R002 as dispatch does.

On 0.23.0 a pipe into a tuple or ordered variable halts RILL-R002.

Selection and dispatch are one topic split in two: only dispatch binds `$` to the selector and
descends paths. Both run a held block (`code-block.access`).
