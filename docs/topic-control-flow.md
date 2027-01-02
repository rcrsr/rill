# rill Control Flow

*Conditionals, loops, break, and return*

## Overview

rill provides singular control flow with no exceptions and no try/catch. Errors halt execution. `guard` captures catchable halts as invalid values for explicit recovery. `retry` re-runs a body that raises a catchable halt.

| Syntax | Description |
|--------|-------------|
| `cond ? then ! else` | Conditional (if-else) |
| `$val -> ? then ! else` | Piped conditional (uses $ as cond) |
| `while (cond) do { body }` | While loop (cond is bool, evaluated before each iteration) |
| `do { body } while (cond)` | Do-while (body first, cond after) |
| `do(limit: N) { body }` | Construct option: sets iteration limit |
| `break` / `$val -> break` | Exit loop |
| `return` / `$val -> return` | Exit block |
| `assert cond` / `assert cond "msg"` | Validate condition, halt on failure |
| `error "msg"` / `$val -> error` | Halt execution with error message |
| `guard { body }` | Run body; replace a catchable halt with an invalid value |
| `retry(attempts: N) { body }` | Retry body up to N times on a catchable halt |
| `timeout(total: d, idle: d) { body }` | Bound body by a wall-time limit, an inactivity limit, or both; expiry → `#RILL_R082` (total) or `#RILL_R083` (idle) |

---

## Conditionals

`?` is the conditional operator. The condition precedes `?`, and `!` introduces the else clause.

### Syntax Forms

```text
condition ? then-body
condition ? then-body ! else-body
$val -> ? then-body ! else-body     # piped form: $ is the condition

# Multi-line forms (? and ! work as line continuations)
condition
  ? then-body
  ! else-body

value -> is_valid
  ? "ok"
  ! "error"
```

### Standalone Form

Condition precedes `?`:

```rill
true ? "yes" ! "no"                 # "yes"
false ? "yes" ! "no"                # "no"
(5 > 3) ? "big" ! "small"           # grouped comparison as condition
```

### Piped Form

Use `$` as condition:

```rill
true -> ? "yes" ! "no"              # "yes" (pipe value must be bool)
5 -> ($ > 3) ? "big" ! "small"      # "big"
```

### Method Conditions

Methods that return booleans work directly as conditions:

```rill
"hello" -> .contains("ell") ? "found" ! "missing"    # "found"
"abc" -> !.empty ? "has content" ! "empty"           # "has content"
```

### Condition Forms

```rill
"test" -> ($ == "test") ? "match" ! "no"   # grouped comparison
"test" -> .eq("test") ? "match" ! "no"     # comparison method
"xyz" -> .contains("x") ? "found" ! "no"   # method as condition
```

### Optional Else

The else branch (`! ...`) is optional:

```rill
true ? "executed"                   # "executed"
5 -> (false ? "skipped")            # 5: when false, returns the current $
```

Without an else branch, a false condition returns the current `$`. If no `$` is bound, the conditional halts with `RILL-R005`, the same way bare `pass` does:

```text
false ? "skipped"                   # Error: RILL-R005 Variable '$' not defined
```

### Else-If Chains

```rill
"B" => $val
$val -> .eq("A") ? "a" ! .eq("B") ? "b" ! "other"   # "b"
```

Multi-line else-if chains improve readability:

```rill
"B" => $val
$val -> .eq("A") ? "a"
  ! .eq("B") ? "b"
  ! "other"
# Result: "b"
```

### Return Value

Conditionals return the last expression of the executed branch:

```rill
true -> ? "yes" ! "no" => $result   # "yes"
false -> ? "yes" ! "no" => $result  # "no"
```

### Block Bodies

Use braces for multi-statement branches:

```rill
true -> ? {
  "step 1" -> log
  "step 2" -> log
  "done"
} ! {
  "skipped"
}
```

Block bodies work with multi-line conditionals:

```rill
"data" => $input
$input -> .empty
  ? { error "Empty input" }
  ! { $input -> .upper }
# Result: "DATA"
```

A conditional branch accepts a type assertion after its block. `:T` asserts the branch result and `:?T` yields whether it has type `T`:

```rill
true ? { 5 }:number ! { 6 }
# Result: 5
```

The suffix does not parse on `while`, `do`, `guard`, `retry`, `pass`, or `timeout` bodies. See [Code Blocks](ref-language.md#code-blocks) for the block rules.

---

## While Loop

Pre-condition loop. Condition is evaluated before each iteration. The body result becomes the next iteration's `$`.

Loop bodies cannot modify outer-scope variables. Use `$` to carry all state. For multiple values, pack them in a dict.

### Syntax

```text
while (condition) do { body }
initial -> while (condition) do { body }
```

### Basic Usage

```rill
# Count to 5
0 -> while ($ < 5) do { $ + 1 }
# Result: 5
```

```rill
# String accumulation
"" -> while (.len < 5) do { "{$}x" }
# Result: "xxxxx"
```

### Condition Forms

```rill
0 -> while ($ < 10) do { $ + 1 }
# Result: 10
```

```rill
"" -> while (.len < 4) do { "{$}x" }
# Result: "xxxx"
```

### Pipe-Seeded While Loop

Pipe a seed value to `while` to prime the accumulator `$`:

```rill
0 -> while ($ < 3) do { $ + 1 }
# Result: 3
```

```rill
"start" -> while ($ != "done") do {
  ($ == "start") ? "middle" ! "done"
}
# Result: "done"
```

### Infinite Loop with Break

```rill
0 -> while (true) do {
  $ + 1 -> ($ > 5) ? break ! $
}
# Result: 6
```

### Iteration Limit

Use `do(limit: N)` as the construct option to set maximum iterations (default: 10,000):

```rill
0 -> while ($ < 10) do(limit: 100) { $ + 1 }
# Result: 10
```

Exceeding the limit halts with `RILL-R010`.

The `do(limit: N)` construct option applies only to that specific loop evaluation, not to the loop body. `limit` is a written positive integer literal; a variable, a computed value, zero, or any spread in `while ... do(...)` or `do(...) { } while` is a parse error (`RILL-P004`). A repeated `limit` is `RILL-P027`. An unknown option halts `#TYPE_MISMATCH`. The old angle-bracket form `do<limit: N>` is a parse error (`RILL-P025`).

### Multiple State Values

When you need to track multiple values across iterations, use `$` as a state dict:

```text
use<ext:app> => $app

# Track iteration count, text, and done flag
[iter: 0, text: $input, done: false]
  -> while (!$.done && $.iter < 3) do {
    $.iter + 1 => $i
    $app.process($.text) => $result
    $result.finished
      ? [iter: $i, text: $.text, done: true]
      ! [iter: $i, text: $result.text, done: false]
  }
# Access final state: $.text, $.iter
```

This pattern replaces the common (but invalid) approach of trying to modify outer variables from inside the loop.

---

## Do-While Loop

Post-condition loop. Body executes first, then condition is checked. Use when you want at least one execution.

### Syntax

```text
do { body } while (condition)
initial -> do { body } while (condition)
```

### Basic Usage

```rill
# Execute at least once, continue while condition holds
0 -> do { $ + 1 } while ($ < 5)
# Result: 5
```

```rill
# String accumulation
"" -> do { "{$}x" } while (.len < 3)
# Result: "xxx"
```

### Pipe-Seeded Do-While Loop

Pipe a seed value to prime the accumulator `$` before the first iteration:

```rill
0 -> do { $ + 1 } while ($ < 3)
# Result: 3
```

```rill
"" -> do { "{$}!" } while (.len < 4)
# Result: "!!!!"
```

### When to Use

- **While** `while (condition) do { body }`: condition checked BEFORE body (may execute 0 times)
- **Do-while** `do { body } while (condition)`: condition checked AFTER body (executes at least once)

### Retry Pattern

Do-while is ideal for retry patterns:

```text
use<ext:app> => $app

do(limit: 5) {
  $app.prompt("Perform operation")
} while (.contains("RETRY"))
# Loop exits when result doesn't contain RETRY
```

### Iteration Limit

```rill
0 -> do(limit: 100) { $ + 1 } while ($ < 10)
# Result: 10
```

---

## Break

Exit a loop early. A `while` or `do` loop yields the value piped to `break`, or the current `$` if `break` is bare. `seq` and `acc` yield the results collected before the breaking element and discard the piped value.

### Syntax

```text
break                    # exit with current $
$value -> break          # exit with value (while/do; seq and acc discard it)
```

### In seq Loop

```rill
[1, 2, 3, 4, 5] -> seq({
  ($ > 3) ? ("found {$}" -> break)
  $
})
# Result: list[1, 2, 3]
```

`seq` discards the piped `"found 4"` string and yields the results collected before the break.

### In While Loop

```rill
0 -> while (true) do {
  ($ + 1) -> ($ > 3) ? break ! $
}
# Result: 4
```

### Break Value

In `seq`, break returns partial results collected before the break:

```rill
["a", "b", "STOP", "c"] -> seq({
  ($ == "STOP") ? break
  $
})
# Result: list["a", "b"]
```

`acc` also catches `break` and returns the partial results list collected up to that point.

### Break Not Allowed

`break` is not supported in `fan`, `filter`, or `fold`:

```text
[1, 2, 3] -> fan({ break })    # ERROR: break not supported in fan
```

---

## Return

Exit a block early. Returns the value piped to `return`, or current `$` if bare.

### Syntax

```text
return                   # exit with current $
$value -> return         # exit with value
```

### In Blocks

```rill
5 => $x
($x > 3) ? ("big" -> return)
"small"
# Result: "big"
```

### Multi-Phase Pipeline

```rill
"content" => $content
# "Read failed" when $content contains ERROR
$content -> .contains("ERROR") ? ("Read failed" -> return)
"processed: {$content}"
# Result: "processed: content"
```

---

## Assert

Validate conditions during execution. Halts the script with a clear error if the assertion fails.

### Syntax

```text
assert condition
assert condition "error message"
$value -> assert condition
```

### Basic Usage

Assert halts execution when the condition evaluates to `false`. If the condition is `true`, the piped value passes through unchanged.

```rill
# Passes: the condition is true
5 -> assert ($ > 0)
# Result: 5
```

```text
-1 -> assert ($ > 0)             # Error: Assertion failed
```

### Custom Error Messages

Provide a descriptive message as the second argument:

```text
"" -> assert !.empty "Empty input not allowed"
# Error: Empty input not allowed
```

```rill
[1, 2, 3] -> assert (.len > 0) "List cannot be empty"
# Result: list[1, 2, 3]
```

### Type Assertions

Combine with type checks to validate input:

```rill
# Passes: the type check succeeds
"hello" -> assert $:?string
# Result: "hello"
```

```text
42 -> assert $:?string           # Error: Assertion failed
```

### In Loops

Assert validates each iteration. The loop halts on the first failing assertion:

```rill
[1, 2, 3] -> seq({
  assert ($ > 0) "Must be positive"
})
# Result: list[1, 2, 3]
```

```text
[1, 0, 3] -> seq({
  assert ($ > 0) "Must be positive"
})
# Error: Must be positive
```

### Pipe Passthrough

When the assertion passes, the piped value flows through unchanged:

```rill
"data" => $input
$input
  -> assert !.empty "Input required"
  -> .upper
  -> assert (.len > 0) "Processed value required"
# Result: "DATA"
```

### Error Behavior

Assert halts when:

| Condition | Error Code | Message |
|-----------|-----------|---------|
| Condition is `false` | `RILL-R015` | Custom message or "Assertion failed" |
| Condition is not boolean | `RILL-R002` | "assert requires boolean condition, got {type}" |
| Condition is invalid | The halt the value holds | The held message |

```text
# Non-boolean condition
"test" -> assert $               # Error: assert requires boolean condition, got string

# Failed assertion with location
-1 -> assert ($ > 0)             # Error: Assertion failed
```

### Validation Patterns

Guard clauses at function start:

```rill
fn(data) {
  assert $data:?list "Expected list"
  assert !$data.empty "List cannot be empty"
  $data -> seq({ $ * 2 })
} => $process
true
```

Multi-step validation:

```text
use<ext:app> => $app

$input
  -> assert $:?string "Input must be string"
  -> .trim
  -> assert !.empty "Trimmed input cannot be empty"
  -> assert (.len >= 5) "Input too short (min 5 chars)"
  -> $app.process()
```

---

## Error

Halt execution immediately with a custom error message. Unlike `assert`, which validates a condition, `error` always halts.

### Syntax

```text
error "message"              # Direct form
$value -> error              # Piped form
```

### Basic Usage

Use `error` with a string literal to halt with a message:

```text
error "Something went wrong"
# Halts execution with: Something went wrong
```

The message argument accepts string literals or piped string values (see Piped Form below).

### Piped Form

Pipe a string value to `error` to use dynamic error messages:

```text
"Operation failed" -> error
# Halts with: Operation failed
```

The piped value must be a string:

```text
"Error occurred" => $msg
$msg -> error
# Halts with: Error occurred

"Status: " => $prefix
404 => $code
"{$prefix}{$code}" -> error
# Halts with: Status: 404
```

Piping non-string values throws a type error:

```text
42 -> error                      # Error: error requires string, got number
```

### String Interpolation

Use interpolation for dynamic error messages:

```text
404 => $code
error "Unexpected status: {$code}"
# Halts with: Unexpected status: 404
```

```text
3 => $step
"timeout" => $reason
error "Failed at step {$step}: {$reason}"
# Halts with: Failed at step 3: timeout
```

### Conditional Usage

Combine `error` with conditionals for guard clauses:

```rill
5 => $x
($x < 0) ? { error "Number must be non-negative" } ! $x
# Result: 5
```

```rill
$data -> .empty ? { error "Data cannot be empty" } ! $data
# Proceeds with $data if not empty
```

### In Blocks

Use `error` in blocks for multi-step validation:

```rill
fn(age) {
  ($age < 0) ? { error "Age cannot be negative: {$age}" }
  ($age > 150) ? { error "Age out of range: {$age}" }
  "Valid age: {$age}"
} => $validate_age
true
```

### Error Behavior

Error halts with `RILL-R016`:

| Pattern | Halts With | Message Source |
|---------|-----------|----------------|
| `error "msg"` | `RILL-R016` | String literal |
| `$val -> error` | `RILL-R016` | Piped value (must be string) |
| `error ""` | `RILL-R016` | Empty message |
| `error 123` | Parse error | `RILL-P004` |

All error responses include the source location from the error statement.

### Multiline Messages

Use triple-quoted strings for formatted error messages:

```text
error """
Error occurred:
- Line 1
- Line 2
"""
```

### Comparison with Assert

| Statement | Condition | Behavior |
|-----------|-----------|----------|
| `assert cond "msg"` | Validates condition | Halts if condition is false, passes through if true |
| `error "msg"` | None | Always halts with message |

Use `assert` when you need to validate a condition. Use `error` when you've already determined that execution cannot continue.

### In Loops

Error halts the loop immediately:

```text
[1, 2, 3] -> seq({
  ($ == 2) ? { error "Halted at 2" }
  $ * 2
})
# Halts on second iteration with: Halted at 2
```

---

## Pass

The `pass` keyword returns the current pipe value (`$`) unchanged. Use it for explicit identity pass-through in conditional branches and dict values.

### In Conditionals

Use `pass` when one branch should preserve the piped value:

```rill
"input" -> .contains("in") ? pass ! "fallback"
# Result: "input"
```

```rill
"data" -> .empty ? { error "Empty input" } ! pass
# Result: "data"
```

### In Dict Values

Use `pass` to include the piped value in dict construction:

```rill
"success" -> { [status: pass, code: 0] }
# Result: dict[code: 0, status: "success"]
```

### In Collection Operators

Preserve elements conditionally:

```rill
[1, -2, 3, -4] -> fan({ ($ > 0) ? pass ! 0 })
# Result: list[1, 0, 3, 0]
```

### Why Use Pass?

The `pass` keyword provides clearer intent than bare `$`:

```text
# Less clear - what does $ mean here?
$cond ? do_something() ! $

# More explicit - reader knows this is intentional no-op
$cond ? do_something() ! pass
```

### Pass Behavior

| Pattern | Returns | Context |
|---------|---------|---------|
| `cond ? pass ! alt` | `$` if true, `alt` if false | Conditional branch |
| `cond ? alt ! pass` | `alt` if true, `$` if false | Conditional branch |
| `[key: pass]` | Dict with `$` as value | Dict construction |
| `-> { pass }` | `$` | Block body |

**Note:** `pass` requires pipe context. Using `pass` without `$` bound throws an error (`RILL-R005`).

### Pass Body Forms

The body forms run a block for side effects, then pass the original pipe value through unchanged. The block's result is always discarded.

| Form | Suppresses catchable halts? |
|------|----------------------------|
| `pass { body }` | No — halts in `body` propagate normally |
| `pass(ignore_halts: true) { body }` | Yes — catchable halts in `body` are suppressed; the pipe value flows through |

```rill
5 -> pass { log($) }
# Logs 5; result is 5
```

```rill
range(1, 4) -> seq({ $ * 10 }) -> pass { log($) }
# Logs the list; result is [10, 20, 30]
```

```rill
10 -> pass(ignore_halts: true) { json(tuple[1]) }
# Result: 10 (body halt suppressed)
```

`pass` accepts the bool options `ignore_halts` and `async`. An unknown option or a non-bool value halts `#TYPE_MISMATCH`, and a spread that repeats a written option halts `#INVALID_INPUT`. The old form `pass<on_error: #IGNORE>` is a parse error (`RILL-P025`). Non-catchable halts (for example a type error, `error`, and `assert`) and `ControlSignal` (`break`, `return`) always propagate out of either body form. See [Collection Slicing](topic-collection-slicing.md#pass-body-forms) for the full reference.

---

## Operational Recovery with `guard`

`guard { body }` executes its body. When the body raises a catchable halt (one no check could have ruled out, such as text that does not parse as a number), `guard` replaces the halt with an invalid value instead of stopping execution. The invalid value carries a `:atom` value identifying the failure.

Mistakes in the script (such as a type error or division by zero), `error`, `assert`, limit halts, and a halt inside a module loaded by `use<>` are never caught and stop the script. See [What Guard Catches](topic-error-handling.md#what-guard-catches).

```text
use<ext:app> => $app

guard { $app.fetch("https://api.example.com/data") } => $result
$result.! ? { error "fetch failed: {$result.!message}" } ! $result.data
```

The `.!` probe tests whether `$result` is invalid. The `.!code` and `.!message` probes read why.

### Invalid Value

An invalid value is a first-class rill value that carries a `:atom` value. It is not an exception. Capture, `??` on the value itself, and the `.!` status probes handle it without halting; using it in a field or index read, a pipe, an operator, a condition, an interpolation, or a collection literal halts. See [Access vs Non-Access](topic-error-handling.md#access-vs-non-access).

```text
use<ext:app> => $app

guard { $app.risky_call() } => $r
$r.!code          # #ok if valid, else an error code such as #TIMEOUT
$r.!              # bool: true if invalid
$r.!message       # string: why it failed, empty if valid
```

Using an invalid value in a pipe, an operator, an interpolation, or a collection literal halts execution. Test with `.!` before use. See [Access vs Non-Access](topic-error-handling.md#access-vs-non-access).

See [Error Handling](topic-error-handling.md) for full patterns and [Error Reference](ref-errors.md) for error codes. The atoms that serve as codes are listed in [Built-in Atoms and the Core Error Set](topic-error-handling.md#built-in-atoms-and-the-core-error-set).

---

## Bounded Retry with `retry(attempts: N)`

`retry(attempts: N) { body }` runs its body up to N times. Each attempt that raises a catchable halt triggers the next attempt. The result is the first successful value, or the final invalid value when all attempts halt.

```text
use<ext:app> => $app

retry(attempts: 3) { $app.fetch("https://api.example.com/data") -> :string } => $result
```

A failing host call yields an invalid value rather than halting, so the body reads the result with `-> :string`. That read raises the held halt and starts the next attempt. A body that only returns the result, as in `{ $app.fetch($url) }`, completes on the first attempt.

`retry` is strictly bounded; N must be a written positive integer literal. A variable, a computed value, or any spread in `retry(...)` is a parse error (`RILL-P004`), and omitting `attempts` halts `#TYPE_MISMATCH`. `retry` catches the same catchable halts as `guard`. The first halt it does not catch (for example a type error, `error`, or `assert`) stops the `retry` with no further attempts.

```text
use<ext:app> => $app

retry(attempts: 3) { $app.fetch("https://api.example.com/data") -> :string } => $result
$result.! ? { error "all retries failed: {$result.!message}" } ! $result
```

### When to Use retry vs. do-while

| Pattern | Use when |
|---------|----------|
| `retry(attempts: N) { ... }` | Fixed maximum attempts, automatic backoff not needed |
| `do { } while (cond)` | Custom retry logic, delay, or condition-based exit |

See [Error Handling](topic-error-handling.md) for retry with backoff patterns.

---

## Timeout Blocks

Timeout blocks bound the execution time of a body. On expiry, the body is cancelled and the block raises a catchable halt. Wrap with `guard` to convert the halt into an invalid value, then use `??` for a fallback.

Two limits are available, singly or together:

| Option | Bounds | Expiry atom |
|------|--------|-------------|
| `total: duration` | Wall-time from block entry | `#RILL_R082` |
| `idle: duration` | Inactivity: time since the last stream chunk or host call return | `#RILL_R083` |

One head may carry both limits, in either order. The first limit to fire ends the body, and the halt carries that limit's atom. A repeated key is a parse error (`RILL-P027`). `timeout()` with neither limit arms nothing and has no effect; the checker reports it as `TIMEOUT_TRIVIAL`. `timeout(...$policy)` supplies the limits from a dict; a spread field that repeats a written limit halts `#INVALID_INPUT`. The old form `timeout<total: d>` is a parse error (`RILL-P025`).

```text
timeout(total: duration("5s"), idle: duration("500ms")) {
  $stream -> seq({ $ })
}
```

### Wall-Time Bound (`total`)

```text
use<ext:app> => $app
timeout(total: duration("500ms")) {
  $app.fetch("https://api.example.com/data")
}
```

The body must finish within 500 ms. If it does not, the block aborts the body and raises a catchable halt carrying `#RILL_R082`. Wrap with `guard` to convert it into an invalid value.

### Inactivity Bound (`idle`)

```text
timeout(idle: duration("200ms")) {
  $stream -> seq({ $ })
}
```

The idle timer restarts each time a stream chunk arrives in the body or a host function call returns, and the restart reaches the idle limit of every enclosing `timeout`. A body doing neither, such as a pure computation, counts as idle. If 200 ms pass with no activity, the block aborts and raises a catchable halt carrying `#RILL_R083`. Wrap with `guard` to surface the halt as an invalid value.

### Duration Argument

The duration expression must evaluate to a `duration` value. A non-duration argument or an unknown option halts with `#TYPE_MISMATCH`. A duration with a months part (`duration("1mo")`, `duration("1y")`), which has no fixed length, halts `#INVALID_INPUT`, as does a `total` or `idle` limit above 2147483647 ms, about 24.8 days:

```text
# Error: #TYPE_MISMATCH — total must be a duration value
timeout(total: 500) { "x" }
```

See [Duration](topic-types.md#duration) for the ways to construct a duration value.

Recover from expiry with `guard` and `??`; see [Timeout Recovery](topic-error-handling.md#timeout-recovery).

### Nesting

Timeout blocks may be nested. The outer timer fires independently of the inner timer:

```text
use<ext:app> => $app
timeout(total: duration("1s")) {
  timeout(total: duration("200ms")) {
    $app.fetch("https://api.example.com/fast")
  }
}
```

When the outer timer fires before the inner body completes, the outer expiry takes precedence. The inner expiry is confined to the inner block's scope. Each `timeout` block creates a scoped `AbortController` that chains to `ctx.signal`; when the timer fires the controller aborts, halting cooperating host functions. Expiry also stops CPU-bound bodies within roughly the yield interval plus the current step, because evaluation yields to the event loop periodically; a single synchronous built-in operation finishes first. The `RILL_R010` iteration ceiling (10,000 elements) applies inside timeout bodies regardless of timeout state.

---

## Control Flow Summary

| Statement | Scope | Effect |
|-----------|-------|--------|
| `break` | Loop | Exit loop; while/do yield current `$`, seq/acc yield results so far |
| `$val -> break` | Loop | Exit loop; while/do yield `$val`, seq/acc discard it |
| `return` | Block/Script | Exit block or script with current `$` |
| `$val -> return` | Block/Script | Exit block or script with value |
| `pass` | Any | Returns current `$` unchanged |
| `pass { body }` | Pipe stage | Run `body` for side effects; pipe value unchanged; halts propagate |
| `pass(ignore_halts: true) { body }` | Pipe stage | Run `body`; suppresses catchable halts in body; pipe value unchanged |
| `assert cond` | Any | Halt if condition false, pass through on success |
| `assert cond "msg"` | Any | Halt with custom message if condition false |
| `error "msg"` | Any | Always halt with error message |
| `$val -> error` | Any | Always halt with piped error message (must be string) |
| `guard { body }` | Any | Replace a catchable halt with an invalid value |
| `retry(attempts: N) { body }` | Any | Retry up to N times on a catchable halt |
| `timeout(total: d, idle: d) { body }` | Block | Abort body on the first limit to fire; catchable halt `#RILL_R082` (total) or `#RILL_R083` (idle); use `guard` to recover |

---

## Patterns

### Guard Clauses

Exit early on invalid conditions (assumes host provides `error()`):

```text
use<ext:app> => $app

fn(data) {
  $data -> .empty ? $app.error("Empty input")
  $data -> :?list ? $ ! $app.error("Expected list")
  $data -> seq({ $ * 2 })
} => $process
```

### Retry with Limit

```text
use<ext:app> => $app

do(limit: 3) {
  $app.prompt("Try operation")
} while (.contains("RETRY"))

.contains("SUCCESS") ? [0, "Done"] ! list[1, "Failed"]
```

### State Machine

```rill
"start" -> while ($ != "done") do {
  ($ == "start") ? "processing" ! ($ == "processing") ? "validating" ! ($ == "validating") ? "done" ! $
}
# Walks through states: start -> processing -> validating -> done
```

### Find First Match

`seq` discards the value piped to `break`, so it cannot return the match. Filter, then take the head.

```rill
list[1, 2, 3, 4, 5] -> filter({ $ > 3 }) -> .head
# Result: 4
```

---

## Loop Syntax Migration

rill previously used `@` as the loop operator with `^(limit: N)` annotations. The current syntax uses `while`/`do` keywords with the `do(limit: N)` construct option.

| Old syntax | New syntax |
|------------|------------|
| `initial -> (cond) @ { body }` | `initial -> while (cond) do { body }` |
| `initial -> @ { body } ? (cond)` | `initial -> do { body } while (cond)` |
| `initial -> (cond) @ ^(limit: N) { body }` | `initial -> while (cond) do(limit: N) { body }` |
| `initial -> @ ^(limit: N) { body } ? (cond)` | `initial -> do(limit: N) { body } while (cond)` |

See [CHANGELOG.md](../CHANGELOG.md) for the full change history.

---

## See Also

- [Variables](topic-variables.md): Scope rules and `$` binding
- [Collections](topic-collections.md): `seq`, `fan`, `filter`, `fold`, `acc` iteration
- [Operators](topic-operators.md): Comparison and logical operators
- [Error Handling](topic-error-handling.md): `#RILL_R082` and `#RILL_R083` recovery patterns; `guard`, `??`, and atom inspection
- [Reference](ref-language.md): Quick reference tables
