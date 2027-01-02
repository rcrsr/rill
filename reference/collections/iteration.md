---
id: iteration
title: Iteration
status: normative
since: 0.24.0
issues: [691, 722]
grammar: []
errors: [RILL-R001, RILL-R002, RILL-R010, RILL-R044, RILL-R045, TYPE_MISMATCH]
depends: [scope, pipe, break]
tests: [collection-operators.test.ts, iterators.test.ts, streams.test.ts, map-iteration.test.ts, sort.test.ts, halt-catchability.test.ts]
---

# Iteration

A collection operator calls a function once for each element of a source, binding the element
to `$`.

## Syntax

```text
source -> op(fn, ...)
op(source, fn, ...)
```

The operators are `seq`, `fan`, `filter`, `fold`, `acc`, and `sort`.

## Evaluation

r[iteration.function-type] A non-function argument is a parameter type mismatch {pending #691}
A function argument of `seq`, `fan`, `filter`, `fold`, `acc`, or `sort` that is not callable MUST halt
with RILL-R001, as `invocation.type` states.

r[iteration.source-kinds] A list, tuple, string, dict, ordered, map, iterator, or stream is a source
A list, a tuple, a string, a dict, an ordered, a map, an iterator, and a stream MUST be accepted
as a source.

r[iteration.other-source] Any other value is not a source
A source of any other kind MUST halt with RILL-R002 in every operator, `sort` included.

r[iteration.tuple] A tuple yields its elements in order
A tuple MUST yield its elements from first to last.

r[iteration.ordered] An ordered yields entry dicts in its own order
An ordered MUST yield one `dict[key: k, value: v]` per entry, in its own order.

r[iteration.list] A list yields its elements in order
A list MUST yield its elements from first to last.

r[iteration.string] A string yields its code points in order
A string MUST yield one string per Unicode code point, from first to last. `"é"` written with a
combining accent yields two elements.

r[iteration.dict] A dict yields one entry dict per key, in key order
A dict MUST yield `dict[key: k, value: v]` for each key, in ascending key order. String keys
MUST compare by UTF-16 code unit, so `"B"` comes before `"a"`.

r[iteration.iterator] An iterator yields each value until it is done
An iterator MUST yield its values in order and stop when it reports done.

r[iteration.stream] A stream yields its chunks and is consumed
A stream MUST yield its chunks in arrival order, and iterating it MUST consume it
(`value.stream`).

r[iteration.chunk-type] Chunks of an undeclared stream share one kind
An operator or built-in that reads a stream declaring no chunk type MUST halt with `#TYPE_MISMATCH`
when a chunk's kind differs from an earlier valid chunk's. The halt MUST be catchable, because no
probe tests a chunk before it arrives.

r[iteration.expansion] An iterator or stream past 10,000 elements halts
Reading an iterator or a stream, except by `$s()`, MUST halt with RILL-R010 when it would yield a
10,001st element.

r[iteration.invoke-expansion] Invoking a stream has the same ceiling {pending #722}
`$s()` MUST halt with RILL-R010 when it would read a 10,001st chunk to reach the resolution value.

r[iteration.sequential-limit] seq, fold, and acc call at most 10,000 times
`seq` and `acc` MUST read an iterator or a stream one element at a time, and MUST halt with RILL-R010
when they need the 10,001st, so an earlier `break` ends them without a halt. `fold` MUST halt with
RILL-R010 when its source holds more than 10,000 elements.

r[iteration.ceiling] fan, filter, and sort share the 10,000-element ceiling
`fan`, `filter`, and `sort` MUST halt with RILL-R010 when the source holds more than 10,000
elements.

r[iteration.limit-first] An over-limit collection or string halts before any call
An operator, `seq` and `acc` included, whose source is a list, tuple, string, dict, ordered, or map
holding more than 10,000 elements MUST halt with RILL-R010 before it calls the function.

r[iteration.extra-argument] An argument past an operator's last parameter halts
`fan` and `filter` take a source, a function, and an options dict. `fold` and `acc` take a
source, a seed, and a function. `sort` takes a source and a key function. One more argument
MUST halt with RILL-R045.

r[iteration.callable] The function argument is callable
A function argument that is not callable MUST halt with `#TYPE_MISMATCH`.

r[iteration.dollar] Each call binds the element to $
Each call MUST bind the element to `$`. A function with a named first parameter MUST receive
the element as that argument.

r[iteration.arity] seq, fan, filter, and sort take exact arity
`seq`, `fan`, `filter`, and `sort` MUST call their function with the element alone. A function
that takes no argument MUST halt with RILL-R045, and a function that requires a second
argument MUST halt with RILL-R044. `seq({ 5 })` MUST halt with RILL-R045, and `seq({ $@ })`
MUST halt with RILL-R044.

r[iteration.arity-single] start_when, stop_when, iterate, and chain take exact arity
`start_when` and `stop_when` MUST call their function with the element alone, `iterate` with the
current value alone, and `chain` with the value alone. A function that takes no argument MUST
halt with RILL-R045, and a function that requires a second argument MUST halt with RILL-R044.
`start_when({ true })` MUST halt with RILL-R045, and `1 -> chain({ $@ })` MUST halt with
RILL-R044.

r[iteration.empty] An empty source calls nothing
An empty source MUST yield the operator's empty result without calling the function.

r[iteration.halt] A halt in a call halts the operator
A halt raised by a call MUST propagate out of the operator, and the operator MUST yield no
value.

## Interactions

`source -> op(args)` passes the source as the first argument (`pipe.call-operand`). Each call
runs in a fresh scope (`scope.iteration`). `break` ends `seq` and `acc` (`break.seq`), and
halts in the other operators (`break.unsupported`). `return` ends one call (`break.return-each`).
A map's entries are stated in `map.iteration`.

## Errors

| Condition | Error | Catchable |
|-----------|-------|-----------|
| The source is not a list, tuple, string, dict, ordered, map, iterator, or stream | RILL-R002 | No |
| A chunk's kind differs in an undeclared stream (`iteration.chunk-type`) | `#TYPE_MISMATCH` | Yes |
| An iterator or stream yields more than 10,000 elements | RILL-R010 | No |
| A list, tuple, string, dict, ordered, or map source holds more than 10,000 elements | RILL-R010 | No |
| An argument past the operator's last parameter | RILL-R045 | No |
| The function argument is not callable | `#TYPE_MISMATCH` | No |
| The function argument is not callable, once #691 is built (`iteration.function-type`) | RILL-R001 | No |
| `seq`, `fan`, `filter`, or `sort` calls a function that takes no argument | RILL-R045 | No |
| `seq`, `fan`, `filter`, or `sort` calls a function that requires a second argument | RILL-R044 | No |
| `start_when`, `stop_when`, `iterate`, or `chain` calls a function that takes no argument | RILL-R045 | No |
| `start_when`, `stop_when`, `iterate`, or `chain` calls a function that requires a second argument | RILL-R044 | No |

## Examples

```rill
"hé" -> seq({ $ })
# Result: list["h", "é"]
```

```rill
dict[b: 1, a: 2] -> seq({ "{$.key}={$.value}" })
# Result: list["a=2", "b=1"]
```

```rill
seq(list[1, 2], fn(x: number) { $x * 10 })
# Result: list[10, 20]
```

```rill
# Error: Collection operators require
5 -> seq({ $ })
```

```rill
tuple[1, 2] -> seq({ $ * 10 })
# Result: list[10, 20]
```

```rill
ordered[b: 1, a: 2] -> seq({ "{$.key}={$.value}" })
# Result: list["b=1", "a=2"]
```

```rill
map["b": 1, "a": 2] -> seq({ "{$.key}={$.value}" })
# Result: list["b=1", "a=2"]
```

```rill
# Error: Iterator expansion exceeded 10000 iterations
range(0, 10001) -> seq({ $ })
```

```rill
# Error: iteration exceeded 10000 iterations
range(0, 10000) -> seq({ $ }) => $big
guard { list[...$big, 0] -> fan({ $ }) }
```

## Notes

The limit on calls in flight across `fan`, `filter`, and `sort` is `call-depth.in-flight`.

Superseded: `iteration.sources`, now `iteration.source-kinds`, and `iteration.non-source`, now
`iteration.other-source`. On 0.23.0 a tuple and an ordered halt RILL-R002 as sources.

On 0.23.0 a dict with number keys yields them as numbers, sorted numerically (#576).
