---
id: invalid-value
title: Invalid values
status: normative
since: 0.24.0
issues: [687, 740, 745, 763, 764]
grammar: [status-probe]
errors: [RILL-P001, RILL-R084, RILL-R085]
depends: []
tests: [status-probe.test.ts, guard-retry.test.ts, vacancy-coerce.test.ts, invalid-value-use.test.ts, map-literal.test.ts, trace-frames.test.ts, invalid-value-selection.test.ts, invalid-value-call.test.ts, invalid-value-type.test.ts, invalid-value-argument.test.ts, invalid-value-bool.test.ts]
---

# Invalid values

An invalid value is a failure held as a value: it carries the halt that produced it, and using
it raises that halt again.

## Syntax

```ebnf
status-probe = ".!" , [ identifier ] ;
```

## Evaluation

r[invalid-value.origin] Recovery, hosts, and parse recovery make invalid values
An invalid value MUST arise only from these: `guard` or `retry` catching a halt; a host that
invalidates a function result, a stream chunk, a stream's resolution value, or an iterator step's
value; the result of a `use<>` resolver; and parse recovery.

r[invalid-value.host-throw] A host function that throws halts {pending #740}
An error a host function throws MUST halt, and the halt MUST be catchable. A rill halt that passes out
through a host function MUST stay as catchable as it was, such as one `halt.host-contract` or
`halt.limit-fatal` covers. A host function that invalidates its result MUST still yield an invalid value.

r[invalid-value.host-code] A host invalidates with a general code {pending #687}
A host MUST be able to invalidate with any general code of the core error set. `ok`, a code made from
an error id such as `#RILL_R045`, and any atom outside the set MUST halt with RILL-R084.

r[invalid-value.status] An invalid value carries a status
An invalid value MUST carry a status with the fields `code`, `message`, `provider`, `raw`, and
`trace`. `code` MUST be the error code of the halt it holds.

r[invalid-value.valid-status] A valid value has the ok status
A valid value MUST report the status code `#ok`, an empty `message`, `provider`, and `raw`,
and an empty `trace`.

r[invalid-value.probe] Status probes never halt
`v.!` MUST yield whether `v` is invalid, and `v.!code`, `v.!message`, `v.!provider`,
`v.!raw`, and `v.!trace` MUST yield the status fields. None of them MUST halt.

r[invalid-value.unknown-field] An unknown status field is rejected {pending #745}
`.!` followed by a name other than `code`, `message`, `provider`, `raw`, or `trace` MUST be rejected
with RILL-P001, naming the five.

r[invalid-value.access] Access raises the held halt
A field read, an index read, a method call, an operator, a condition, or a pipe into a target that
uses the value MUST raise the halt the invalid value holds, at the place of access.

r[invalid-value.probe-access] A probe on an invalid value raises its halt {pending #763}
An existence check (`.?name`, `.?$k`, `.?[sel]`, or `.?^key`, with or without `&T`) and a type
check `:?T` on an invalid value MUST raise the halt the value holds, at the place of the probe.

r[invalid-value.hold] Holding an invalid value is not access
A capture, a variable read, a `??` test, and a status probe MUST NOT raise the held halt.

r[invalid-value.interpolate] Interpolating an invalid value raises its halt
An interpolation whose value is invalid MUST raise the halt it holds.

r[invalid-value.collection] A collection literal does not hold an invalid value
An invalid value written as an element, a field, or a position of a list, dict, tuple, or ordered
literal MUST raise the halt it holds.

r[invalid-value.map] A map literal does not hold an invalid value
An invalid value written as an entry of a map literal MUST raise the halt it holds.

r[invalid-value.operator-result] No operator or built-in collects an invalid value {pending #764}
An operator or built-in MUST NOT yield a collection holding an invalid value. One that would collect
one MUST raise the halt it holds. This covers a call result in `seq`, `fan`, and `acc`; a stream
chunk or iterator step value in `filter`, `sort`, `take`, `skip`, `batch`, `window`, `start_when`,
`stop_when`, `debounce`, `throttle`, and `sample`; and an iterator step value in `.entries` and
`.values`. An invalid predicate result
or sort key is stated in `filter.invalid`, `slicing.predicate-invalid`, and `sort.invalid-key`.

r[invalid-value.host-nested] A host collection holding an invalid value halts {pending #764}
A host function result that is a collection holding an invalid value at any depth MUST halt with
RILL-R085. The whole result MAY still be invalid (`invalid-value.origin`).

r[invalid-value.host-step] A host chunk or step value is one host result {pending #764}
A chunk of a host stream and a value of a host iterator step MUST each count as one host result. The
whole chunk or value MAY be invalid. One that is a collection holding an invalid value at any depth
MUST halt with RILL-R085.

r[invalid-value.chunk-type] The chunk type check skips an invalid chunk {pending #764}
An invalid chunk MUST take no part in `iteration.chunk-type`, wherever it stands in its stream.

r[invalid-value.host-variable] An invalid host variable is rejected at creation {pending #764}
A host variable that is invalid, or that holds an invalid value at any depth, MUST be rejected when
the host creates the runtime, with a message that names the variable, whether or not a script reads
it.

r[invalid-value.trace-order] The trace is append-only
`.!trace` MUST list frames in the order they were added, origin first and latest last. Adding a
frame MUST NOT remove or change an earlier one.

r[invalid-value.trace-kind] A host frame means a host function {pending #745}
A frame's `kind` MUST be `"host"` only when a host function raised the halt.

r[invalid-value.trace-name] An origin frame names what the script wrote {pending #745}
An origin frame's `fn` MUST be the operator, keyword, or function name in the source, such as `"/"`.

r[invalid-value.trace-access] Access appends an access frame
Raising the held halt on access MUST append one frame whose `kind` is `"access"`.

r[invalid-value.trace-catch] A catch appends a guard-caught frame
When `guard` catches a halt, it MUST append one frame whose `kind` is `"guard-caught"` and whose
`fn` is `"guard"`.

## Interactions

`??` replaces an invalid value, since an invalid value is vacant (`vacancy.vacant`). It does not
replace the halt a read through an invalid value raises: that receiver is not a missing selection
(`vacancy.missing`). The type
of `.!code` is `union(error_code, #ok)` (`error-code.status`). Which halts become invalid
values is stated in `guard` and `halt.catchable`.

## Errors

| Condition | Error | Catchable |
|-----------|-------|-----------|
| `.!` is followed by an unknown field name (`invalid-value.unknown-field`) | RILL-P001 | No |
| A host invalidates with a code outside the general codes (`invalid-value.host-code`) | RILL-R084 | No |
| A host function result, stream chunk, or iterator step value is a collection holding an invalid value (`invalid-value.host-nested`, `invalid-value.host-step`) | RILL-R085 | No |

## Examples

```rill
guard { json(tuple[1]) } => $r
tuple[$r.!, $r.!message, $r ?? 0]
# Result: tuple[true, "tuples are not JSON-serializable", 0]
```

```rill
5 => $v
tuple[$v.!, $v.!message]
# Result: tuple[false, ""]
```

```rill
# Error: tuples are not JSON-serializable
guard { json(tuple[1]) } => $r
$r + 1
```

```rill
# Error: tuples are not JSON-serializable
guard { json(tuple[1]) } => $r
"{$r}"
```

```rill
# Error: tuples are not JSON-serializable
guard { json(tuple[1]) } => $r
list[$r]
```

```rill
# Error: tuples are not JSON-serializable
guard { json(tuple[1]) } => $r
$r.name ?? "fallback"
```

```rill pending=763
# Error: tuples are not JSON-serializable
guard { json(tuple[1]) } => $r
$r.?a
```

```rill pending=764
# Error: tuples are not JSON-serializable
guard { json(tuple[1]) } => $r
list[1] -> seq({ ($ == 1) ? $r ! 0 })
```

## Notes

Until #740 is built, a host function that throws also yields an invalid value, which
`invalid-value.origin` does not list.

The first line of the message of an error a host function throws reaches the script as `.!message`,
unredacted, so a host keeps secrets out of the errors it throws.
