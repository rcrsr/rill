---
id: pass
title: Pass
status: normative
since: 0.24.0
issues: [729, 751]
grammar: [pass, pass-block]
errors: [RILL-P004, RILL-P025, RILL-R002, RILL-R005, TYPE_MISMATCH]
depends: [conditional]
tests: [pass.test.ts, pass-parsing.test.ts, pass-async.test.ts]
---

# Pass

`pass` yields the incoming `$` unchanged; `pass { body }` runs a body for its effects and then
yields the incoming `$`.

## Syntax

```ebnf
pass       = "pass" ;
pass-block = "pass" , construct-options , block ;
```

```text
pass                              the incoming $
v -> pass { body }                run body, yield v
v -> pass(ignore_halts: true) { body }
v -> pass(async: true) { body }
```

## Static rules

r[pass.target-body] pass after an arrow takes a body
`v -> pass` with no body MUST be rejected with RILL-P004.

## Evaluation

r[pass.identity] pass yields the incoming $
`pass` MUST yield the `$` bound where it stands. With none bound, it MUST halt with RILL-R005.

r[pass.body] A pass body runs and its result is discarded
`v -> pass { body }` MUST run `body` with `$` bound to `v`, discard its result, and yield `v`.

r[pass.halts] A pass body halt propagates by default
A halt in a `pass` body MUST propagate unless `ignore_halts` or `async` is true.

r[pass.ignore] ignore_halts suppresses catchable halts
With `ignore_halts: true`, a catchable halt in the body MUST be discarded, and `pass` MUST yield
`v`. A non-catchable halt, `break`, and `return` MUST still propagate, unless `async` is true.

r[pass.async] async runs the body without waiting
With `async: true`, `pass` MUST yield `v` without waiting for the body to finish. A halt in the body
MUST NOT reach the script; it goes to the host, which awaits the body at `dispose()` for
a bounded time.

r[pass.async-boundary] An async body bounds return and break {pending #751}
In a body with `async: true`, `return` MUST end that body only, its value MUST be discarded, and the
host MUST NOT be told of it. A `break` that no loop, `seq`, or `acc` inside the body catches MUST halt
with RILL-R002, and that halt goes to the host as `pass.async` states.

r[pass.empty-body] An empty pass body is rejected {pending #729}
A `pass` body that holds no statement MUST be rejected with RILL-P004.

## Errors

| Condition | Error | Catchable |
|-----------|-------|-----------|
| `-> pass` with no body | RILL-P004 | No |
| `pass` where no `$` is bound | RILL-R005 | No |
| A `break` that nothing inside an async body catches; it goes to the host (`pass.async-boundary`) | RILL-R002 | No |
| The options are written in angle brackets (`construct-options.parens`) | RILL-P025 | No |
| `ignore_halts` or `async` is not a bool (`construct-options.dict`) | `#TYPE_MISMATCH` | No |
| A `pass` body holds no statement (`pass.empty-body`) | RILL-P004 | No |

## Examples

```rill
"in" -> .contains("i") ? pass ! "fallback"
# Result: "in"
```

```rill
"s" -> { dict[status: pass] }
# Result: dict[status: "s"]
```

```rill
5 -> pass { $ * 100 }
# Result: 5
```

```rill
10 -> pass(ignore_halts: true) { json(tuple[1]) }
# Result: 10
```

## Notes

`dispose()` waits at most 5000 ms for the bodies of async passes.

On 0.23.0 the options are written `pass<on_error: #IGNORE>` and `pass<async: true>`, and that form
now halts RILL-P025.
`on_error` accepts only `#IGNORE`, and any other value raises RILL-P004.
