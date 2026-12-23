---
id: stop-when
title: stop_when
status: normative
since: 0.24.0
issues: [691, 737]
grammar: []
errors: [RILL-R001]
depends: [slicing, iteration, break]
tests: [collection-operators.test.ts, collection-slicing.test.ts, builtin-functions-slicing.test.ts]
---

# stop_when

`stop_when` yields the elements of a source up to and including the first one a predicate
accepts.

## Syntax

```text
stop_when(source, predicate) -> list
```

## Evaluation

r[stop-when.through-match] stop_when yields through the first match
`stop_when(p)` MUST yield a list of the elements from the first through the first element for
which `p` yields `true`, that element included, in source order.

r[stop-when.once] The predicate is not called after the first match
After `p` yields `true`, `stop_when` MUST NOT call `p` again.

r[stop-when.element-reads] stop_when reads no element after the match {pending #737}
Over an iterator or a stream, `stop_when` MUST read one element at a time and MUST NOT read past the
first match, so it bounds a source that never ends.

r[stop-when.no-match] No match yields every element
When `p` yields `false` for every element, `stop_when` MUST yield every element.

r[stop-when.function-type] A predicate that is not callable halts {pending #691}
A `stop_when` predicate that is not callable MUST halt with RILL-R001, as `invocation.type` states.

## Interactions

The sources and the result kind are stated in `slicing.sources` and `slicing.to-list`, and a
predicate that yields a non-bool in `slicing.predicate-bool`. The predicate's arity is stated
in `iteration.arity-single`, and `break` in it in `break.other-operators`.

## Errors

| Condition | Error | Catchable |
|-----------|-------|-----------|
| The predicate is not callable (`stop-when.function-type`) | RILL-R001 | No |

## Examples

```rill
list[list[1, 5, 2] -> stop_when({ $ > 4 }), list[1, 2] -> stop_when({ $ > 4 })]
# Result: list[list[1, 5], list[1, 2]]
```

## Notes

On 0.23.0 a predicate that is not callable halts RILL-R040, catchable.
