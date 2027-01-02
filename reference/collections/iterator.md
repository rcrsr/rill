---
id: iterator
title: Iterators
status: normative
since: 0.24.0
issues: [765]
grammar: []
errors: [RILL-R007, RILL-R009, RILL-R085]
depends: [iteration, value, vacancy]
tests: [iterators.test.ts]
---

# Iterators

An iterator is a position in a sequence of values that are made as they are read.

## Syntax

```text
$i.value     the value at the position
$i.done      whether the sequence has ended
$i.next()    the iterator at the next position
```

## Evaluation

r[iterator.value] .value reads the current value
`.value` MUST yield the value at the iterator's position.

r[iterator.value-done] A finished iterator has no value
`.value` on an iterator that is done MUST halt with RILL-R009.

r[iterator.done] .done reports the end of the sequence
`.done` MUST yield `true` when the sequence has ended and `false` otherwise.

r[iterator.host-done] A host step's done is a bool {pending #765}
A host iterator step whose `done` is not a bool MUST halt with RILL-R085, which is not catchable
(`halt.host-contract`).

r[iterator.next] .next() yields the iterator at the next position
`.next()` MUST yield an iterator one position later and MUST NOT move the one it is called on. On an
iterator that is done, it MUST yield an iterator that is done.

r[iterator.next-function] .next without parentheses is a function
`$i.next` MUST yield the function that `$i.next()` calls, and MUST NOT call it.

r[iterator.fields] .value and .done are fields, not methods
`$i.value` and `$i.done` MUST be read without parentheses. Parentheses after either MUST call the value
the field holds, so `$i.done()` halts with RILL-R007.

## Interactions

Operators read an iterator as `iteration.iterator` states. An iterator is never empty
(`vacancy.empty`) and is not comparable (`equality.iterator`).

## Errors

| Condition | Error | Catchable |
|-----------|-------|-----------|
| `.value` on an iterator that is done | RILL-R009 | No |
| Parentheses follow `.done`, or a `.value` that holds no function | RILL-R007 | No |
| A host iterator step's `done` is not a bool (`iterator.host-done`) | RILL-R085 | No |

## Examples

```rill
range(0, 3) => $i
list[$i.value, $i.next().value, $i.done]
# Result: list[0, 1, false]
```

```rill
# Error: Dict has no field 'value'
range(0, 0) => $i
$i.value
```

## Notes

When #689 is built, `invocation.not-function` changes the halt of `$i.done()` to RILL-R002.
