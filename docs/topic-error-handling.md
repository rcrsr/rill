# rill Error Handling

*Invalid values halt; recover with guard, retry, and status probes*

## Overview

rill has no exceptions and no try/catch. Errors are values.

A failure that `guard` or `retry(attempts: N)` catches, or one a host reports, becomes an **invalid value**; any other failure halts the script. Invalid values carry a status sidecar with an error code, message, and trace. Any access on an invalid value halts execution.

Recovering from a halt requires explicit `guard` or `retry(attempts: N)` blocks, which catch only the halts no check could have ruled out. A mistake in the script, such as a type error, halts through them; see [What Guard Catches](#what-guard-catches).

| Concept | Syntax | Purpose |
|---------|--------|---------|
| Status probe | `$x.!` | Test whether a value is invalid |
| Status field | `$x.!code` | Read the error atom from the sidecar |
| Guard recovery | `guard { body }` | Catch a halt; return the invalid value |
| Filtered guard | `guard(on: #AUTH) { body }` | Catch only specific error atoms |
| Retry | `retry(attempts: 3) { body }` | Re-enter the body up to N times |
| Vacancy default | `$x ?? fallback` | Replace a vacant or missing value |
| Presence check | `$x.?field` | Test field existence on a valid value without halting |

---

## Status Sidecar

Every rill value logically carries a status sidecar. Valid values share one frozen singleton (zero allocations). Invalid values carry a populated clone.

The sidecar has a fixed shape:

| Field | Type | Meaning |
|-------|------|---------|
| `code` | atom, a member of `union(#ok, error_code)` | `#ok` on a valid value, else an error code such as `#TIMEOUT` |
| `message` | string | Human-readable description |
| `provider` | string | Name of the component that produced the error |
| `raw` | dict | Provider-specific payload |
| `trace` | list | Ordered sequence of trace frames |

Read sidecar fields using `.!field` on any value:

```rill
"hello".!               # false  (valid value — not invalid)
"hello".!code           # #ok
"hello".!message        # ""
"hello".!provider       # ""
```

`.!` never halts. It bypasses the access gate and reads the sidecar directly.

---

## Access vs Non-Access

Not all operations behave the same when applied to an invalid value. The access gate enforces a strict two-category split.

**Access forms halt on an invalid value:**

| Form | Example |
|------|---------|
| Field read | `$x.name` |
| Index read | `$x[0]` |
| Method call | `$x.upper` |
| Pipe | `$x -> fn` |
| Arithmetic | `$x + 1` |
| Type assertion | `$x :string` |
| Interpolation | `"{$x}"` |
| Collection literal entry | `list[$x]`, `tuple[$x]`, `dict[a: $x]`, `ordered[a: $x]` |
| Condition or bool operand | `$x ? a ! b`, `!$x`, `$x && true`, `assert $x`, `while`, `do ... while` |
| Predicate result or sort key | A `filter`, `start_when`, `stop_when`, or `sort` function that returns `$x` |
| Read with a default | `$x.name ?? fallback`, `$x[0] ?? fallback` |

**Non-access forms pass the invalid value through unchanged:**

| Form | Example |
|------|---------|
| Capture | `$x => $y` |
| Status probe | `$x.!` |
| Default operator | `$x ?? fallback` |
| `guard` / `retry(attempts: N)` wrapping | `guard { $x.name }` |

`??` supplies a default for an invalid value only when it applies to the value itself. A field, index, or method read on an invalid value raises the held halt before `??` runs, so `$x.name ?? "x"` does not recover. Write `$x ?? fallback`, or test `.!` first.

```rill
guard { "x" -> number } => $r
$r ?? "fallback"
# Result: "fallback"
```

```rill
# Error: RILL-R038
guard { "x" -> number } => $r
$r.name ?? "fallback"
```

Access halts on an invalid value are **catchable** by `guard` and `retry(attempts: N)`. Many other halts are not; see [What Guard Catches](#what-guard-catches). A halt raised while a module loaded by `use<>` runs also passes through `use<>`, `guard`, and `retry(attempts: N)`; see [Modules](integration-modules.md#halts-inside-a-module).

```rill
"valid" => $v
$v.upper
# Result: "VALID"
```

```rill
# Error: access halt
guard { json(tuple[1]) } => $x
$x.upper
```

Test `.!` before probing a field or type of a value that may be invalid:

```rill
guard { "x" -> number } => $r
$r.! ? "no value" ! ($r.?name ? "named" ! "unnamed")
# Result: "no value"
```

---

## Error Atoms (`:atom`)

Error codes are atoms. An atom literal is an identifier prefixed with `#`. Names are case-sensitive; error codes are uppercase by convention only. Atoms are identified and compared by name; nothing is registered.

Read the code from any value's sidecar:

```rill
"ok".!code
# Result: #ok
```

A valid value's code is always `#ok`. An invalid value's code is the atom set at invalidation time.

`:atom` is the 16th primitive type in rill. Two atoms with the same name are equal.

Convert between atoms and strings with the built-in forms:

| Operation | Syntax | Result |
|-----------|--------|--------|
| Atom to string | `#TIMEOUT -> string` | `"TIMEOUT"` (no `#` sigil) |
| String to atom | `"TIMEOUT" -> atom` | `#TIMEOUT` atom identity |
| Any well-formed name | `"BOGUS" -> atom` | `#BOGUS` |
| The sentinel name | `"ok" -> atom` | `#ok` |
| Malformed name | `"1x" -> atom` | Halts `#INVALID_INPUT` |

The `.!code` probe returns the atom value. Pass `#CODE` literals to `on:` as one atom or a list.

A name is well-formed when it starts with a letter or underscore and continues with letters, digits, or underscores. Atoms with different names are never equal, so `#WIRED` does not equal `#WIRELESS`:

```rill
(#WIRED == #WIRELESS)
# Result: false
```

```rill
(#WIRED -> string)
# Result: "WIRED"
```

Names are case-sensitive, so a lowercase spelling is a different atom:

```rill
(#timeout == #TIMEOUT)
# Result: false
```

```rill
"ok" -> atom
# Result: #ok
```

A malformed name halts instead of converting:

```rill
"1x" -> atom
# Error: cannot convert string "1x" to atom: not a valid atom name
```

---

## Built-in Atoms and the Core Error Set

rill defines these atoms. Every halt and every invalid value carries one of them as its code, except `#ok`, which is not an error code. The remaining atoms form the **core error set**, a closed list that hosts cannot extend:

| Atom | Meaning |
|------|---------|
| `#ok` | Not an error code. Code on every valid value; never appears on invalid values |
| `#R001` | Ordinary error code. Carried by an invalid value from a parse-recovery node and by a synthesized or host-built `retry` node with an attempt count below 1 (script `retry(attempts: 0)` is a parse error, `RILL-P004`) |
| `#R999` | Unhandled extension throw reshaped at the extension boundary |
| `#TIMEOUT` | Operation exceeded its time limit |
| `#RILL_R###` | Family of 36 atoms, one per halting registry error. Each is named for its error ID and carries that halt's code, for example `#RILL_R038` for a failed conversion. The names are `RILL_R001`, `RILL_R002`, `RILL_R003`, `RILL_R005` to `RILL_R010`, `RILL_R012`, `RILL_R015`, `RILL_R016`, `RILL_R036` to `RILL_R038`, `RILL_R040` to `RILL_R044`, `RILL_R054` to `RILL_R058`, `RILL_R060`, `RILL_R061`, `RILL_R064` to `RILL_R066`, `RILL_R082`, `RILL_R083`, `RILL_R085`, and `RILL_R088` to `RILL_R090`. See [Error Reference](ref-errors.md) |
| `#RILL_R082` | `timeout(total)` wall-time bound exceeded; recover with `guard`, then `??` on the result |
| `#RILL_R083` | `timeout(idle)` inactivity bound exceeded; recover with `guard`, then `??` on the result |
| `#AUTH` | Authentication failure (HTTP 401) |
| `#FORBIDDEN` | Authorization failure after authentication (HTTP 403, scope mismatch, content-filter block) |
| `#RATE_LIMIT` | Temporal throttling (HTTP 429); recover via retry-after |
| `#QUOTA_EXCEEDED` | Account-level resource exhaustion (billing credits, plan limit) |
| `#UNAVAILABLE` | Service or resource not available |
| `#NOT_FOUND` | Requested resource does not exist |
| `#CONFLICT` | State conflict (e.g. duplicate write) |
| `#INVALID_INPUT` | Input failed validation; also: `sort` key extractor returns a vacant value (an invalid key raises the halt it holds); negative `n` for `take`/`skip`; `n <= 0` for `batch`/`window`; `step <= 0` for `window`; negative or non-integer count for `repeat()`, `.repeat`, `.pad_start` and `.pad_end`; non-positive or non-integer `concurrency` for `fan`/`filter`; unknown option key for `fan`/`filter`; zero `step` for `range`; non-integer index for `[]`, `.at`, or list dispatch; zero `step` for `slice<>`; a string argument to `duration()`, or a string piped into `duration`, not in printed form; a duration with a months part given to `timeout` `total` or `idle`, `debounce`, `throttle`, `sample`, or `idle_flush`; a `timeout` `total` or `idle` above 2147483647 ms; negative `.subtract` result, negative `.multiply` factor, non-finite or fractional-month `.multiply` result, and `.total_ms` on a calendar duration; vector dimension mismatch for `.similarity`/`.dot`/`.distance` |
| `#PROTOCOL` | Response shape violates documented contract (parse failure, schema mismatch) |
| `#DISPOSED` | Extension was called after disposal |
| `#TYPE_MISMATCH` | Failed `:type` assertion or conversion; also: `==`, `!=`, `.eq`, `.ne`, `.has`, `.has_any`, `.has_all` between operands whose types cannot overlap (including an atom outside a closed set, such as `.!code` against a misspelled code), `sort` key extractor produces mixed types across elements, `sort` `key_fn` argument is non-callable, tuple comparison receives different-length or differently-typed tuples, or `start_when`/`stop_when` predicate returns a non-bool value; a non-string selector on a dict or stream; a non-number component in `duration(...dict[...])`, wrong-typed argument to `datetime()` or to datetime/duration methods such as `.add`, `.subtract`, `.multiply`, `.diff`; non-vector argument to `.similarity`/`.dot`/`.distance`; non-dict options for `fan`/`filter`; non-number `concurrency` for `fan`/`filter`; `filter` predicate returns a non-bool value; typed capture or typed destructure element that fails its type |

`#ok` is lowercase because it is a reserved sentinel, not a user-visible error. Scripts and hosts cannot produce `#ok` as an error code. You can write `#ok` as a literal to compare against a sidecar code, or build the value with `"ok" -> atom`. `.!code` has the closed type `union(error_code, #ok)`, so comparing it with any other atom halts `#TYPE_MISMATCH`; see [Literal Members](topic-type-system.md#literal-members).

```rill
("hello".!code == #ok)
# Result: true
```

Hosts cannot add error codes. A host reports a domain failure with the nearest core code and carries the detail in `raw`. See [Extension Authoring](#extension-authoring).

The core error set is the type `error_code`. A recovered halt carries a member of it:

```rill
guard { json(tuple[1]) } => $r
$r.!code -> :?error_code
# Result: true
```

A valid value's code is `#ok`, which is not a member:

```rill
"hi".!code -> :?error_code
# Result: false
```

Every `.!code` value is a member of `union(#ok, error_code)`, and `.^type` reports it, printed `union(error_code, #ok)`. `.^effective` reports the own type:

```rill
("hi".!code.^type == union(#ok, error_code))
# Result: true
```

```rill
"hi".!code.^effective.name
# Result: "atom"
```

---

## Guard Recovery

`guard` runs a body once. If the body halts with a catchable signal, `guard` returns the invalid value instead of propagating the halt.

```rill
"ok" => $result
guard { $result.upper }
# Result: "OK"
```

When the body halts:

```rill
guard { json(tuple[1]) } => $r
$r.!code
# Result: #INVALID_INPUT
```

Use `.!` to check whether `guard` caught a halt:

```rill
"hello" => $val
guard { $val.upper } => $out
$out.!
# Result: false
```

### Filtered Guard

Add `(on: #CODE)` or `(on: list[#CODE, ...])` to catch only specific codes. Halts with non-matching codes propagate:

```rill
guard(on: #INVALID_INPUT) { json(tuple[1]) } ?? 9
# Result: 9
```

```text
use<ext:app> => $app
guard(on: list[#TIMEOUT, #UNAVAILABLE]) {
  $app.fetch("https://api.example.com")
}
```

Every name must belong to the core error set (see [Built-in Atoms and the Core Error Set](#built-in-atoms-and-the-core-error-set)). A written name outside it is a parse error (`RILL-P004`), so a misspelled code fails before the script runs. A computed `on` value, such as a variable, is checked when the guard runs and halts `#TYPE_MISMATCH` when it holds a code outside the set:

```rill
guard(on: #CARD_DECLINED) { 1 }
# Error: '#CARD_DECLINED' is not a core error code
```

A written `on: list[]` is also a parse error. A computed empty list halts `#INVALID_INPUT`. Neither means catch everything:

```rill
guard(on: list[]) { 1 / 0 }
# Error: on: list[] is empty
```

Omit `on:` and write `guard { ... }` to catch every catchable halt. Options written in angle brackets, such as `guard<on: #AUTH>`, `retry<limit: 3>`, or `timeout<total: d>`, are a parse error (`RILL-P025`) that names the parenthesized form.

### What Guard Catches

One question decides whether `guard` and `retry(attempts: N)` catch a halt: could a probe, a comparison, or the source text have ruled it out before the operation ran? If so, the script has a mistake and the halt escapes, as do limit halts, host contract violations, and deliberate or host stops. Every other halt is caught.

**Caught:**

| Halt | Examples |
|------|----------|
| Access to an invalid value | A value a host function returned with `ctx.invalidate` |
| Host function failure | An error a host function throws, raised when the script uses the `#R999` result |
| Resolution failure | A resolver that is missing (`RILL-R054`) or fails (`RILL-R056`), or returns source text when the host supplied no `parseSource` (`RILL-R061`) |
| Policy and extension failure | A policy denial (`RILL-R088`), a policy transform cycle (`RILL-R089`), an extension too large to brand (`RILL-R090`) |
| Stream chunk mismatch | A chunk whose type differs from the earlier chunks of an undeclared stream (`#TYPE_MISMATCH`) |
| Time bound | `RILL-R012`, `RILL-R082`, `RILL-R083` |
| Value past its range | Arithmetic overflow; a datetime, duration, or string past its limit; a host time offset out of range |
| Content failure with no probe | Text that does not parse as a number, datetime, duration, or atom; an invalid regex pattern; `json` of a value it does not carry |

**Never caught:**

| Halt | Examples |
|------|----------|
| Mistake in the script | A type error other than a stream chunk mismatch, division by zero, an undefined name, a missing field or index, a method the value's type lacks, a wrong argument, a broken type lock, a malformed type, and converting, interpolating (an `error` message included), or `.join`-ing a value with no printed form, such as a function, iterator, or vector (`RILL-R036`) |
| Step, depth, or in-flight limit | `RILL-R010`, `RILL-P015` (in the script itself) |
| Host contract violation | `RILL-R074`, `RILL-R084`, `RILL-R085` |
| Deliberate stop | `error "..."`, `assert` |
| Host stop | An `autoExceptions` match, a host abort, a call after `ctx.dispose()` |

A halt inside a source module loaded by `use<>` also propagates; `guard` around `use<>` catches only the failures to resolve or brand the resource: `RILL-R054`, `RILL-R056`, `RILL-R061`, and `RILL-R090`. A `RILL-P015` parse error is never caught in the script itself, but in a module loaded by `use<>` it arrives as `RILL-R056`, which `guard` catches. See [Modules](integration-modules.md#halts-inside-a-module).

```rill
# Error: RILL-R002
guard { 1 / 0 }
```

```text
# Error: non-catchable — 'error' propagates through guard
guard { error "fatal" }
```

### Check First

Rule out a script mistake before the operation runs:

| Risk | Check |
|------|-------|
| Missing field | `$d.?name`, or `$d.name ?? fallback` |
| Wrong type | `$x -> :?number` |
| Zero divisor, value out of bounds | A comparison, such as `($n == 0)` |

```rill
dict[total: 10, count: 0] => $stats
($stats.count == 0) ? 0 ! ($stats.total / $stats.count)
# Result: 0
```

`??` replaces a missing or vacant value. It does not catch a halt raised while its left side is computed, so `(1 / 0) ?? 9` halts, as does `$r.name ?? 9` on an invalid `$r`.

---

## Side-Effect Suppression with `pass(ignore_halts: true)`

The `pass` keyword has three distinct forms. Two of them, the body forms, interact with halts.

| Form | Suppresses catchable halts? |
|------|----------------------------|
| Bare `pass` | N/A — references current `$`; halts `#RILL_R005` if `$` is unbound |
| `pass { body }` | No — runs body for side effects; pipe value flows through; halts in body propagate |
| `pass(ignore_halts: true) { body }` | Yes — runs body; suppresses catchable halts in body; pipe value flows through |

Use `pass(ignore_halts: true)` when a side-effect block (logging, metrics, audit calls) may halt and you do not want the halt to break the surrounding pipeline:

```rill
10 -> pass(ignore_halts: true) { json(tuple[1]) }
# Result: 10 (the body halt is suppressed; pipe value is unchanged)
```

Without `ignore_halts: true`, halts in the body propagate normally:

```text
# Error: #INVALID_INPUT — body halt propagates
10 -> pass { json(tuple[1]) }
```

`pass` accepts the bool options `ignore_halts` and `async`. An unknown option, or a value that is not a bool, halts `#TYPE_MISMATCH`. Empty `pass()` is legal and means the same as `pass { body }`. The old angle-bracket form `pass<on_error: #IGNORE>` is a parse error (`RILL-P025`); write `pass(ignore_halts: true)`.

### What Is and Is Not Suppressed

`pass(ignore_halts: true)` follows the [rule `guard` follows](#what-guard-catches). Two categories always propagate out of the body:

| Signal | Behavior |
|--------|----------|
| Non-catchable halts (for example a type error, `error "..."`, and `assert`) | Propagate; the pipeline halts |
| `ControlSignal` (`break`, `return`) | Propagate to the enclosing construct |

See [Collection Slicing](topic-collection-slicing.md#pass-body-forms) for the full reference of all three `pass` forms.

---

## Timeout Recovery

`timeout(total)` and `timeout(idle)` blocks produce catchable halts on expiry. The expiry halt propagates like any other catchable halt: it must be caught by `guard` before `??` can supply a fallback.

| Timeout kind | Expiry atom | Recovery pattern |
|-------------|-------------|-----------------|
| `timeout(total: duration)` | `#RILL_R082` | `guard { timeout(total: d) { body } }` |
| `timeout(idle: duration)` | `#RILL_R083` | `guard { timeout(idle: d) { body } }` |

Wrap the timeout block in `guard` to prevent the halt from stopping execution:

```text
use<ext:app> => $app
guard {
  timeout(total: duration("500ms")) {
    $app.fetch("https://api.example.com/slow")
  }
} ?? "fallback"
```

The `??` operator after `guard` supplies the fallback when guard catches the expiry.

One head carries both limits. The first to fire ends the body, and the halt carries that limit's atom:

```text
use<ext:app> => $app
guard {
  timeout(total: duration("5s"), idle: duration("500ms")) {
    $app.fetch("https://api.example.com/slow")
  }
} ?? "fallback"
```

Branch on the specific atom to handle timeout distinctly from other errors:

```text
use<ext:app> => $app
guard {
  timeout(total: duration("500ms")) {
    $app.fetch("https://api.example.com/slow")
  }
} => $result
$result.! ? {
  ($result.!code -> .eq(#RILL_R082)) ? "timed out"
  ! "other error: {$result.!message}"
} ! $result
```

See [Control Flow](topic-control-flow.md#timeout-blocks) for the full timeout block reference, including nesting semantics and cancellation behavior.

---

## Retry

`retry(attempts: N)` re-enters its body up to N times. Each failed attempt appends a `guard-caught` trace frame. On success, the body result is returned. If all N attempts fail, the final invalid value is returned with N trace frames. A halt that `guard` would not catch ends the `retry` at once, with no further attempts.

```text
use<ext:app> => $app
retry(attempts: 3) {
  $app.fetch("https://api.example.com") -> :string
}
```

A failing host call yields an invalid value rather than halting, so the body reads the result with `-> :string`. That read raises the held halt and starts the next attempt.

Attempt count rules:

| N | Behavior |
|---|----------|
| `>= 1` | Body runs up to N times |
| `0` | Parse error: `retry(attempts: 0)` is rejected by the parser (`RILL-P004`) |
| Variable or computed | Parse error (`RILL-P004`): `attempts` is a written positive integer literal |

`attempts` is required; `retry { body }` and `retry() { body }` halt `#TYPE_MISMATCH`. Any spread in `retry(...)` is a parse error (`RILL-P004`). `retry(attempts: N)` accepts the same `on:` forms as `guard` (`on: #CODE` or `on: list[#CODE, ...]`) and the same core error set. Non-matching halts propagate immediately.

`retry` re-runs the body only when it halts. A body that returns an invalid value, such as a host result from `ctx.invalidate`, is not a failed attempt: `retry` yields that value without running the body again. Read the value inside the body, with `-> :string` or another type assertion, to raise its halt.

```text
use<ext:app> => $app
retry(attempts: 3, on: #UNAVAILABLE) {
  $app.fetch("https://api.example.com") -> :string
}
```

After all attempts fail, read the trace to see how many attempts ran:

```text
use<ext:app> => $app
retry(attempts: 3) {
  $app.fetch("https://api.example.com") -> :string
} => $result
$result.!trace -> filter({ $.kind == "guard-caught" }) -> .len      # 3 when every attempt fails
```

---

## Vacancy and `??`

A value is **vacant** when it is empty or invalid. `isVacant` (host API) covers both cases.

Empty values are: `""`, `0`, `false`, `[]`, `[:]`.

The `??` operator provides a fallback when a value is vacant:

```rill
[:] => $empty
$empty.name ?? "unknown"
# Result: "unknown"
```

```rill
[name: "alice"] => $user
$user.name ?? "unknown"
# Result: "alice"
```

`??` returns the fallback when the left-hand side is missing or vacant, and adds no halt of its own for either case. A halt raised while the left-hand side is computed still propagates. A read through an invalid value is such a halt: `$r.name ?? "unknown"` raises the halt `$r` holds, so write `$r ?? ...` or test `$r.!`.

### Presence Check `.?field`

On a valid value, `.?field` checks whether a field exists without halting. Test `.!` first on a value that may be invalid: `$r.?name` yields `false` on an invalid `$r`, while `$r -> .?name` raises the held halt.

```rill
[name: "alice"] => $user
$user.?name
# Result: true
```

```rill
[name: "alice"] => $user
$user.?age
# Result: false
```

Combine `.?field` with `??` to inspect and fall back:

```rill
[name: "alice"] => $user
$user.?age ? ($user.age) ! ($user.name ?? "no name")
# Result: "alice"
```

---

## Trace Model

Every access on an invalid value appends an `access` frame to the sidecar trace. `guard` and `retry(attempts: N)` append a `guard-caught` frame when they intercept a halt.

Frames accumulate in append order. Prior frames are never copied; only the new frame is added (O(1) per append).

Frame fields:

| Field | Type | Meaning |
|-------|------|---------|
| `site` | string | Source location (`file.rill:line`) |
| `kind` | string | One of six kinds; see table below |
| `fn` | string | Host fn name, operator, or type op; `""` when not applicable |
| `wrapped` | dict | Status dict (`code`, `message`, `provider`, `raw`); empty except on `wrap` frames |

Frame kinds:

| Kind | Appended when |
|------|--------------|
| `host` | A host function calls `ctx.invalidate` or throws, or the runtime raises an evaluation failure, such as a string that does not parse as a number or a time bound. A halt leaving a built-in, method, or host function call adds another. |
| `type` | A type assertion fails, or a built-in rejects content, such as `json` of a tuple or `datetime` of unparsable text. |
| `access` | An invalid value is accessed (pipe, method, arithmetic, etc.), or a halt leaves a script function call. |
| `guard-caught` | A `guard` or `retry(attempts: N)` block catches a halt. |
| `guard-rethrow` | Reserved; nothing appends it. Accessing a caught value again appends `access`. |
| `wrap` | An `error` statement has an interpolated message; `wrapped` carries that error's own status. |

Read the trace with `.!trace`:

```text
use<ext:app> => $app
guard { $app.fetch("https://api.example.com") } => $result
$result.!trace -> seq({
  "{$.kind} at {$.site}"
})
```

When `retry(attempts: 3)` exhausts its attempts, the trace holds three `guard-caught` frames:

```rill
retry(attempts: 3) {
  "x" -> number
} => $result
$result.!trace -> filter({ $.kind == "guard-caught" }) -> .len
# Result: 3
```

The frames before them record the failure from the last attempt only. `retry(attempts: N)` adds one `guard-caught` frame per attempt, so an exhausted block carries `N` of them.

---

## Composition Patterns

### Check Before Access

Test validity before accessing fields on a potentially invalid value:

```rill
"hello" => $val
$val.! ? "invalid" ! $val.upper
# Result: "HELLO"
```

### Guard Then Inspect

Use `guard` to contain a halt, then inspect the result:

```rill
"hello" => $val
guard { $val.upper } => $out
$out.! ? "failed: {$out.!message}" ! $out
# Result: "HELLO"
```

### Retry With Fallback

Combine `retry(attempts: N)` and `??` for resilient access:

```text
use<ext:app> => $app
retry(attempts: 3) {
  $app.fetch("https://api.example.com") -> :string
} => $result
$result ?? "fallback response"
```

### Filter by Code

Handle specific errors differently using filtered guard:

```text
use<ext:app> => $app
guard(on: #TIMEOUT) {
  $app.fetch("https://api.example.com/slow")
} => $timeout_result

guard(on: #AUTH) {
  $app.fetch("https://api.example.com/secure")
} => $auth_result
```

### Read Error Code

Branch on the specific error atom:

```text
use<ext:app> => $app
guard { $app.fetch("https://api.example.com") } => $result
$result.! ? {
  ($result.!code -> .eq(#TIMEOUT)) ? "timed out"
  ! ($result.!code -> .eq(#AUTH)) ? "auth failed"
  ! "unknown error: {$result.!message}"
} ! $result
```

---

## Extension Authoring

Extensions produce invalid values using `ctx.invalidate` at call time. They cannot add error codes.

The factory receives an `ExtensionFactoryCtx`:

```typescript
interface ExtensionFactoryCtx {
  readonly signal: AbortSignal;
}
```

### Report a Domain Failure

Inside a callable's `fn`, use `ctx.invalidate(error, meta)` to return an invalid value instead of throwing. `meta.code` must belong to the core error set. Pick the nearest code and carry the domain detail in `raw`:

```typescript
fn: async (args, ctx) => {
  const result = await charge(args.card);
  if (result.declined) {
    return ctx.invalidate(result, {
      code: 'INVALID_INPUT',
      provider: 'payment',
      raw: { message: 'Card declined', reason: 'CARD_DECLINED' },
    });
  }
  return result.id;
}
```

`ctx.invalidate` throws `RILL-R084` at the call when `meta.code` is `ok` or outside the core error set. The script reads the detail from the sidecar:

```text
use<ext:payment> => $pay
guard { $pay.charge("4111") } => $r
$r.!reason
```

When a domain value is a valid result rather than a failure, return it as a string and convert it with `-> atom` in the script.

### Produce Invalid Values

`ctx.invalidate` takes the same shape for any failure that fits a core code:

```typescript
fn: async (args, ctx) => {
  if (!args.url.startsWith('https://')) {
    return ctx.invalidate(args.url, {
      code: 'INVALID_INPUT',
      provider: 'my-ext',
      raw: { message: 'URL must use HTTPS' },
    });
  }
  return await fetch(args.url).then(r => r.text());
}
```

### Catch Extension Throws

Use `ctx.catch(thunk, detector)` to reshape uncaught throws into invalid values:

```typescript
fn: async (args, ctx) => {
  return ctx.catch(
    () => riskyOperation(args.input),
    (err) => err instanceof NetworkError
      ? { code: 'UNAVAILABLE', provider: 'my-ext', raw: { message: 'Network request failed' } }
      : { code: 'R999', provider: 'my-ext', raw: { message: 'Operation failed' } }
  );
}
```

`ctx.catch` returns the thunk's result on success. On a matching throw, it returns an invalid `RillValue`. A detector that returns `null` yields an invalid `#R999` value whose `.!message` is the first line of the thrown error's message.

Unhandled throws are reshaped to `#R999` at the extension boundary automatically.

### Disposal

Disposing the runtime context with `ctx.dispose()` aborts its signal. A call made after that halts with a non-catchable `RuntimeHaltSignal` carrying `#DISPOSED`, so `guard` and `retry` cannot recover it. See [Cancellation](integration-host.md#cancellation) in the host integration guide.

An extension's own `dispose()` releases its resources. It lives on `ExtensionFactoryResult`, and the host calls it:

```typescript
const ext = createMyExtension(config, ctx);
// ... use ext ...
await ext.dispose?.();
```

---

## See Also

| Document | Description |
|----------|-------------|
| [Control Flow](topic-control-flow.md) | Conditionals, loops, `error`, and `assert` |
| [Operators](topic-operators.md) | `??`, `.?field`, type assertions |
| [Types](topic-types.md) | Primitives and value types |
| [Type System](topic-type-system.md) | Type checking and assertions |
| [Error Reference](ref-errors.md) | All error codes with causes and resolutions |
| [Host API](ref-host-api.md) | TypeScript embedding API |
| [Developing Extensions](integration-extensions.md) | Writing reusable host function packages |
| [Reference](ref-language.md) | Complete syntax and semantics |
