---
id: guard
title: Guard
status: normative
since: 0.24.0
issues: []
grammar: [guard-block]
errors: [INVALID_INPUT, RILL-P001, RILL-P004, RILL-P025, TYPE_MISMATCH]
depends: [invalid-value]
tests: [guard-retry.test.ts]
---

# Guard

`guard { body }` runs a body and turns a catchable halt inside it into an invalid value.

## Syntax

```ebnf
guard-block = "guard" , [ construct-options ] , block ;
```

```text
guard { body }
guard(on: #CODE) { body }
guard(on: list[#A, #B]) { body }
```

## Static rules

r[guard.on-codes] A selector names core error codes
Every atom written in `on` MUST be in the closed core error set. An atom outside it MUST be rejected
with RILL-P004.

r[guard.on-empty] A selector is not empty
A written `on: list[]` MUST be rejected with RILL-P004.

r[guard.on-single] A selector may be one atom
`on: #CODE` MUST mean `on: list[#CODE]`.

r[guard.not-target] guard is not a pipe target
`v -> guard { body }` MUST be rejected with RILL-P001. To run a body on `v`, write
`v -> { guard { body } }`.

## Evaluation

r[guard.on-runtime] A computed selector is checked when it runs
An `on` value computed at run time MUST halt with `#INVALID_INPUT` when it is an empty list, and
with `#TYPE_MISMATCH` when it holds a value outside the closed core error set.

r[guard.pass] A body that completes yields its value
When the body completes, `guard` MUST yield its result unchanged.

r[guard.catch] A catchable halt becomes an invalid value
When the body raises a catchable halt, `guard` MUST yield an invalid value holding that halt.

r[guard.selector] A selector narrows the catch
With `on`, `guard` MUST catch only halts whose code is listed, and MUST let any other halt
propagate.

r[guard.non-catchable] A non-catchable halt passes through
A non-catchable halt (`halt.non-catchable`, `halt.probe-rule`, `halt.limit-fatal`,
`halt.host-contract`) MUST propagate out of `guard`. So MUST a resource that uses itself
(`use.cycle`) and every halt raised while a source module runs (`use.module-halt`).

r[guard.signals] Control signals pass through
`break` and `return` in the body MUST pass through `guard` (`break.not-halt`).

r[guard.dollar] The body sees the incoming $
`$` in the body MUST be the `$` bound where `guard` stands.

## Errors

| Condition | Error | Catchable |
|-----------|-------|-----------|
| `guard` is written as a pipe target | RILL-P001 | No |
| A written `on` names an atom outside the core set, or is empty | RILL-P004 | No |
| The selector is written in angle brackets | RILL-P025 | No |
| A computed `on` is an empty list | `#INVALID_INPUT` | No |
| A computed `on` holds a value outside the core set | `#TYPE_MISMATCH` | No |

## Examples

```rill
guard { json(tuple[1]) } => $r
$r.! ? "failed" ! $r
# Result: "failed"
```

```rill
guard { "x" } -> .upper
# Result: "X"
```

```rill
# Error: Assertion failed
guard { 5 -> assert ($ > 9) }
```

## Notes

On 0.23.0 the selector is written `guard<on: list[#A]>` and takes a list only, and the angle form
now halts RILL-P025.
