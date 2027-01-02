---
id: annotation-access
title: Annotation access
status: normative
since: 0.24.0
issues: []
grammar: [annotation-access, annotation-existence]
errors: [RILL-R003, RILL-R008]
depends: [annotation]
tests: [annotations.test.ts, type-inner-outer.test.ts]
---

# Annotation access

`$f.^key` reads the annotation a function carries under `key`.

## Syntax

```ebnf
annotation-access = "." , "^" , identifier ;
annotation-existence = ".?" , "^" , identifier , [ "&" , type-ref ] ;
```

```text
$f.^key           read
$f.^key ?? d      read with a fallback
$f.?^key          test for presence
$f.?^key&T        test for presence with a type
```

## Evaluation

r[annotation-access.read] .^key reads a function annotation
`$f.^key` on a function MUST yield the value stored under `key` on that function.

r[annotation-access.missing] A missing key halts
`$f.^key` for a key the function does not carry MUST halt with RILL-R008.

r[annotation-access.fallback] ?? replaces a missing annotation
`$f.^key ?? d` on a function MUST yield `d` when `key` is missing, and when its value is vacant
(`vacancy.fallback`). On a value that is not a function, the halt MUST NOT be replaced.

r[annotation-access.non-function] Only functions carry readable annotations
`$v.^key`, for any key other than `type` and `effective`, on a value that is not a function
MUST halt with RILL-R003.

r[annotation-access.presence] .?^key tests for an annotation
`$f.?^key` MUST yield whether the function carries `key` in its stored annotations, and MUST NOT halt. It does not consult the probes `type` and `effective`, so `$f.?^type` and `$f.?^effective` MUST yield false unless the function stores those keys, although `$f.^type` and `$f.^effective` read.

r[annotation-access.presence-type] A type qualifier narrows the presence test
`$f.?^key&T` MUST yield `true` only when the function carries `key` with a value of type `T`.

r[annotation-access.presence-other] .?^key on a value that cannot carry annotations is false
`$v.?^key` MUST yield false when `$v` is not a function.

r[annotation-access.no-params] .params on a function halts, naming the replacement
`$f.params` on a function MUST halt with RILL-R008, with a message naming `.^type.annotations` and
`.^type.inner`.

r[annotation-access.no-input] .^input and .^output halt, naming the replacement
`$f.^input` and `$f.^output` on a function that stores no such key MUST halt with RILL-R008,
with a message naming `.^type.inner` or `.^type.outer`. A stored `input` or `output` key MUST
read as any other key.

## Interactions

Which annotations a function carries is stated in `annotation.attach`. Parameter annotations
are read from the function's type (`introspection.annotations`), not with `.^key`.
`.params`, `.^input`, and `.^output` are removed (`annotation-access.no-params`,
`annotation-access.no-input`). `.^type`
and `.^effective` read a value's type (`introspection.type-probe`, `carried-type`).

## Errors

| Condition | Error | Catchable |
|-----------|-------|-----------|
| `.^key` names a key the function lacks | RILL-R008 | No |
| `.^key` on a value that is not a function | RILL-R003 | No |
| `.params` on a function | RILL-R008 | No |
| `.^input` or `.^output` on a function that stores neither | RILL-R008 | No |

## Examples

```rill
^(min: 0, max: 100) fn(x) { $x } => $f
tuple[$f.^min, $f.^max]
# Result: tuple[0, 100]
```

```rill
^("adds one") fn(x) { $x + 1 } => $f
$f.^description
# Result: "adds one"
```

```rill
fn(x) { $x } => $f
$f.^unit ?? "none"
# Result: "none"
```

```rill
# Error: annotation not found: ^a
5 => $v
$v.^a
```

```rill
5 => $v
$v.?^a
# Result: false
```

```rill
fn(x) { $x } => $f
$f.?^type
# Result: false
```

## Notes

When #763 is built, `invalid-value.probe-access` narrows `annotation-access.presence-other`,
which then covers valid values only.

On 0.23.0 `.params` on a function yields a dict of its parameters, and parameter annotations are
read as `$f.params.x.__annotations.key`.
