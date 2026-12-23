---
id: carried-type
title: Carried types
status: normative
since: 0.24.0
issues: [690, 733]
grammar: []
errors: [RILL-P001]
depends: [type-value, structural-typing, any, union, inference, assertion]
tests: [equality-gate.test.ts, declared-types.test.ts, type-assertions.test.ts, capture-types.test.ts]
---

# Carried types

A value carries the type a `:T` assertion labeled it with, its asserted type, or the type a `declaration` set, its declared type; this concept states how that carried type travels, is replaced, and is reported.

## Static rules

r[carried-type.reserved-key] The annotation key effective is reserved
`^(effective: ...)` MUST raise RILL-P001 on a capture and on a closure, because `effective`
names the `.^effective` probe.

## Evaluation

r[carried-type.carriage] A carried type follows the value
An asserted type MUST follow its value through the pipe value `$`, a plain capture, a grouped
expression, and `pass`.

r[carried-type.carriage-param] A carried type follows the value into a parameter
A parameter that receives a value by call or by pipe MUST receive the carried type with it.

r[carried-type.carriage-declared] A declared type follows the value like an asserted type
A declared type MUST follow its value through the same paths as an asserted type, and a later
assertion or declaration MUST replace it.

r[carried-type.declared-probe] The type probe reports a declared type
`.^type` MUST report a declared type the value carries, and `.^effective` MUST ignore it.

r[carried-type.replace] A new assertion replaces the type
A later assertion, except `:any` (`assertion.any`), MUST replace the carried type. An
assertion narrows the carried type: a value carrying `union(string, number)` that passes
`-> :number` carries `number`.

r[carried-type.computed] A computed result takes its own type
The result of an operator other than `??`, a method, call, conditional, loop, `guard`, `retry`,
or block MUST take its own type and MUST NOT inherit the carried type of its operands.

r[carried-type.fallback] A fallback keeps the left operand's type
`a ?? b` MUST yield `a`, when it selects `a`, with the carried type of `a`. With `$x` carrying
`union(string, number)` and holding 42, `($x ?? 1).^type` is `union(number, string)`.

r[carried-type.fallback-right] A fallback keeps the right operand's type {pending #733}
`a ?? b` MUST yield `b`, when it selects `b`, with the carried type of `b`.

r[carried-type.element] An element of a labeled collection carries the collection's part
Reading an element or field from a collection with an asserted type MUST give the element the
asserted element or field type. This holds for `[i]`, `.name`, `.$k`, and iteration. A part typed
`any` MUST carry its own type.

r[carried-type.entry] An iterated entry's value carries the field type {pending #690}
Iterating a dict, an ordered, or a map with a carried type MUST give each entry's `value` the type
of that field, or the map's value type.

r[carried-type.map-value] A map selection carries the value type {pending #690}
`$m[sel]`, `$m.$k`, and `sel -> $m` on a map with a carried type MUST give the selected value the
map's value type.

r[carried-type.own-element] An element of a collection with no carried type carries its own type
Reading an element or field from a collection with no carried type MUST give the element no carried
type, so `.^type` and `equality.no-overlap` judge its own type. This holds for `[i]`, `.name`,
`.$k`, and iteration. The collection keeps its inferred type (`inference.literal-union`).

r[carried-type.destruct] Destructuring a labeled collection carries the part into each variable
A `destruct<...>` of a list or dict with a carried type MUST give each bound variable the carried
element or field type, as `carried-type.element` gives a read.

r[carried-type.no-part] A carried type with no element type gives elements their own type
A read from a collection whose carried type is a bare kind such as `list`, is `list(any)`, or is a
union MUST give the element no carried type, as `carried-type.own-element` states.

r[carried-type.type-probe] The type probe reports the carried type
`.^type` MUST report the most recent carried type the value has, and its own type when it
carries none.

r[carried-type.effective-probe] The effective probe reports the own type
`.^effective` MUST report the type of the value itself and ignore any carried type. With no
carried type, `.^type` and `.^effective` MUST agree.

r[carried-type.equality] A carried type does not change equality
Two values with equal contents MUST compare equal whatever types they carry, whenever the
comparison completes.

## Interactions

A capture locks to the carried type, as `type-lock.asserted` states. A pipe into a union sets
the carried type, as `conversion.union` states.

## Errors

| Condition | Error | Catchable |
|-----------|-------|-----------|
| `^(effective: ...)` is written | RILL-P001 | No |

## Examples

```rill
42 => $x:union(string, number)
$x.^type -> .signature
# Result: "union(number, string)"
```

```rill
42 => $x:union(string, number)
$x.^effective -> .signature
# Result: "number"
```

```rill pending=690
dict[a: 1] => $d:dict(a: union(number, string))
$d -> seq({ $.value == "x" })
# Result: list[false]
```

```rill
42 -> :union(string, number) -> (1 + 1) -> .^type -> .signature
# Result: "number"
```

```rill
list[1, 2] => $l:list(union(number, string))
$l[0] -> .^type -> .signature
# Result: "union(number, string)"
```

```rill
# Error: #TYPE_MISMATCH
list[1, "a"] -> seq({ $ == "a" })
```

```rill
list[1, "a"] => $l:list(union(number, string))
$l -> seq({ $ == "a" })
# Result: list[false, true]
```

## Notes

Superseded: `carried-type.inferred-element` and `carried-type.collection-element`, now
`carried-type.own-element`.

On 0.23.0 the right operand of `??` loses its carried type (#733).

A host reads the own type through the host boundary, never the carried type.

Before 0.24.0, `.^type` read the own type. Scripts that dispatch on `$v.^type.name` read
`$v.^effective.name` instead.
