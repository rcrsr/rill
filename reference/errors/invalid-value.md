---
id: invalid-value
title: Invalid values
status: normative
since: 0.24.0
issues: [687, 740, 745, 763, 764]
grammar: [status-probe]
errors: [RILL-P001, RILL-R084, RILL-R085]
depends: []
tests: [status-probe.test.ts, guard-retry.test.ts, vacancy-coerce.test.ts, invalid-value-use.test.ts, map-literal.test.ts, trace-frames.test.ts, invalid-value-compare.test.ts, invalid-value-selection.test.ts, invalid-value-call.test.ts, invalid-value-type.test.ts, invalid-value-argument.test.ts]
---

# Invalid values

An invalid value is a failure held as a value: it carries the halt that produced it, and using
it raises that halt again.

## Syntax

```ebnf
status-probe = ".!" , [ identifier ] ;
```

## Evaluation

r[invalid-value.origin] Recovery and hosts make invalid values
An invalid value MUST arise only from `guard` or `retry` catching a halt, or from a host
function that invalidates its result.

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
A field read, an index read, a method call, an operator, or a pipe into a target that uses the
value MUST raise the halt the invalid value holds, at the place of access.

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

r[invalid-value.operator-result] seq, fan, and acc raise an invalid result's halt {pending #764}
`seq`, `fan`, and `acc` MUST raise the halt that an invalid call result holds.

r[invalid-value.host-nested] A host collection holding an invalid value halts {pending #764}
A host function result that is a collection holding an invalid value at any depth MUST halt with
RILL-R085. The whole result MAY still be invalid (`invalid-value.origin`).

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

`??` replaces an invalid value, since an invalid value is vacant (`vacancy.vacant`). The type
of `.!code` is `union(error_code, #ok)` (`error-code.status`). Which halts become invalid
values is stated in `guard` and `halt.catchable`.

## Errors

| Condition | Error | Catchable |
|-----------|-------|-----------|
| `.!` is followed by an unknown field name (`invalid-value.unknown-field`) | RILL-P001 | No |
| A host invalidates with a code outside the general codes (`invalid-value.host-code`) | RILL-R084 | No |
| A host function returns a collection holding an invalid value (`invalid-value.host-nested`) | RILL-R085 | No |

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

The first line of the message of an error a host function throws reaches the script as `.!message`,
unredacted, so a host keeps secrets out of the errors it throws.
