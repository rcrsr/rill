---
id: sort
title: sort
status: normative
since: 0.24.0
issues: [736, 744, 752]
grammar: []
errors: [INVALID_INPUT, RILL-R002, RILL-R010, TYPE_MISMATCH]
depends: [iteration, duration, datetime]
tests: [sort.test.ts, map-sort.test.ts, invalid-value-bool.test.ts]
---

# sort

`sort` orders a source's elements ascending, by the elements or by a key a function computes,
keeping equal keys in source order.

## Syntax

```text
source -> sort
source -> sort(key_fn)
```

## Evaluation

r[sort.ascending] sort orders elements ascending
`sort` MUST order elements from the smallest key to the largest. Without `key_fn`, an element
MUST be its own key.

r[sort.key-fn] key_fn computes each element's key
With `key_fn`, each element's key MUST be the result of calling `key_fn` with the element bound
to `$`.

r[sort.stable] Equal keys keep source order
Elements with equal keys MUST keep their source order.

r[sort.comparable] Numbers, strings, and tuples have an order
Keys MUST compare when all are numbers, all are strings, or all are tuples of one length.
Strings MUST compare by UTF-16 code unit. Tuples MUST compare slot by slot from the first.

r[sort.temporal] Durations and datetimes order as the ordering operators do
Keys MUST compare when all are durations or all are datetimes, in the order
`duration.ordering` and `datetime.ordering` give. Two duration keys that
`duration.ordering-disagree` leaves unordered MUST halt with RILL-R002.

r[sort.incomparable] Any other pair of keys halts
Comparing two keys of different types, two bools, two atoms, two lists, two dicts, or tuples of
different lengths MUST halt with `#TYPE_MISMATCH`.

r[sort.no-order] Keys with no order halt RILL-R002 {pending #744}
Comparing two keys that the ordering operators cannot compare MUST halt with RILL-R002.

r[sort.vacant-key] An empty key halts
A `key_fn` result that is empty MUST halt with `#INVALID_INPUT`.

r[sort.empty-key] An empty key orders as any other key {pending #752}
A `key_fn` result that is empty MUST compare as the same value does without `key_fn`, so `""` sorts
before every other string.

r[sort.invalid-key] An invalid key raises its halt
A `key_fn` call that returns an invalid value MUST raise the halt that value holds
(`invalid-value.access`).

r[sort.key-callable] key_fn is callable
A `key_fn` that is not callable MUST halt with `#TYPE_MISMATCH`.

r[sort.options] sort takes fan's options {pending #736}
`sort(key_fn, options)` MUST accept and check an options dict as `fan` does (`fan.concurrency`,
`fan.options-dict`, `fan.options-number`, `fan.options-positive`, `fan.options-unknown`). Key calls MAY
overlap.

r[sort.to-list] A list, tuple, string, iterator, or stream sorts to a list
`sort` over a list, a tuple, a string, an iterator, or a stream MUST yield a list. A string MUST sort its
code-point elements (`iteration.string`).

r[sort.dict] A dict sorts to an ordered
`sort` over a dict MUST yield an `ordered` whose fields follow the sorted entries. Without
`key_fn`, an entry's key MUST be its dict key. With `key_fn`, `$` MUST be the entry dict.

r[sort.map] A map sorts to a map
`sort` over a map MUST yield a map ordered by the sorted entries, with the same key and value
types. Without `key_fn`, an entry's key MUST be its map key. With `key_fn`, `$` MUST be the entry
dict from `map.iteration`, and the result MUST be ordered by the key `key_fn` returns.

r[sort.ordered-source] An ordered sorts to an ordered
`sort` over an ordered MUST sort its entries and yield an `ordered`, as `sort.dict` does for a
dict.

## Interactions

A tuple is a source and yields its elements (`iteration.tuple`). `sort[0]` indexes the
sorted result (`pipe.call-operand`).

## Errors

| Condition | Error | Catchable |
|-----------|-------|-----------|
| Two keys have no order | `#TYPE_MISMATCH` | No |
| Two duration keys disagree in months and milliseconds | RILL-R002 | No |
| `key_fn` returns an empty value | `#INVALID_INPUT` | No |
| `key_fn` is not callable | `#TYPE_MISMATCH` | No |
| The source is not a list, tuple, string, dict, ordered, map, iterator, or stream | RILL-R002 | No |
| The source holds more than 10,000 elements | RILL-R010 | No |

## Examples

```rill
list[3, 1, 2] -> sort
# Result: list[1, 2, 3]
```

```rill
list["banana", "fig", "apple"] -> sort({ .len })
# Result: list["fig", "apple", "banana"]
```

```rill
dict[c: 3, a: 1, b: 2] -> sort({ $.value })
# Result: ordered[a: 1, b: 2, c: 3]
```

```rill
list[tuple[2, "b"], tuple[1, "z"], tuple[2, "a"]] -> sort
# Result: list[tuple[1, "z"], tuple[2, "a"], tuple[2, "b"]]
```

```rill
map["b": 2, "a": 1] -> sort
# Result: map["a": 1, "b": 2]
```

```rill
map["a": 3, "b": 1] -> sort({ $.value })
# Result: map["b": 1, "a": 3]
```

```rill
ordered[b: 2, a: 1] -> sort
# Result: ordered[a: 1, b: 2]
```

```rill
list[duration(...dict[ms: 2]), duration(...dict[ms: 1])] -> sort
# Result: list[1ms, 2ms]
```

```rill
tuple[3, 1, 2] -> sort
# Result: list[1, 2, 3]
```

```rill
# Error: RILL-R002
now() -> sort
```

```rill
# Error: sort: cannot compare bool with bool
list[true, false] -> sort
```

## Notes

When #764 is built, `invalid-value.operator-result` covers a chunk or step value that is invalid.

When #752 is built, `sort.empty-key` replaces `sort.vacant-key`.

Superseded: `sort.list`, now `sort.to-list`, and `sort.ordered`, now `sort.ordered-source`. On 0.23.0 `sort` over an ordered halts
`#TYPE_MISMATCH`.
