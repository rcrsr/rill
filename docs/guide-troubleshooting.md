# rill Troubleshooting

*Common mistakes, why they happen, and how to fix them*

## No Implicit Type Coercion

rill never converts between types automatically. Operations that silently coerce in other languages produce errors in rill.

### String + Number

```text
"count: " + 5
# Error: Arithmetic requires number, got string
```

**Fix:** Use string interpolation or explicit conversion.

```rill
"count: {5}"
# Result: "count: 5"
```

```rill
5 -> string
# Result: "5"
```

### Number from String

```text
"42" -> $ + 1
# Error: Arithmetic requires number, got string
```

**Fix:** Convert with `-> number`.

```rill
"42" -> number -> ($ + 1)
# Result: 43
```

Non-numeric strings throw on conversion:

```text
"abc" -> number
# Error: Cannot convert "abc" to number
```

## No Truthiness

rill requires actual `bool` values for conditions. Empty strings, zero, and empty lists are not "falsy."

### Condition Expects Boolean

```text
"hello" ? "yes" ! "no"
# Error: Conditional requires boolean, got string
```

**Fix:** Produce a boolean explicitly.

```rill
"hello" -> .empty -> (!$) ? "yes" ! "no"
# Result: "yes"
```

```rill
0 -> ($ == 0) ? "zero" ! "nonzero"
# Result: "zero"
```

### Negation Requires Boolean

```text
!"hello"
# Error: Negation requires boolean, got string
```

**Fix:** Negate a boolean expression.

```rill
"hello" -> .empty -> !$
# Result: true
```

## Type-Locked Variables

Variables lock to the type of their first assignment. Reassigning a different type fails.

```rill
"hello" => $x
"world" => $x            # OK: string to string
```

```text
42 => $x
# Error: cannot assign number to string variable $x
```

**Fix:** Use a new variable or convert the value.

```rill
"hello" => $x
42 -> string => $x       # OK: still a string
```

## Collections lock element types too

A collection locks to its element or field types, not only its kind.

```rill
list[1] => $x
list["a"] => $x
# Error: RILL-R001
```

**Fix:** Annotate the first capture with the wider type.

```rill
list[1] => $x:list(union(number, string))
list["a"] => $x
# Result: list["a"]
```

A dict lock is exact, so an extra key halts too. A tuple lock is positional, so a longer tuple halts. A function locks to its full signature, so a function with different parameters halts.

```rill
dict[a: 1] => $x
dict[a: 1, b: 2] => $x
# Error: RILL-R001
```

```rill
tuple[1] => $x
tuple[1, 2] => $x
# Error: RILL-R001
```

```rill
fn(n: number) { $n } => $f
fn(s: string) { $s } => $f
# Error: RILL-R001
```

**Fix:** Annotate the first capture with the wider type, or use a second name.

## Missing Dict Keys

Accessing a key that does not exist throws an error. rill has no `undefined` or `null`.

```text
[name: "alice"] => $person
$person.age
# Error: Dict has no field 'age'
```

**Fix:** Use `??` for a default value, or `.?key` to check existence.

```rill
[name: "alice"] => $person
$person.age ?? 0
# Result: 0
```

```rill
[name: "alice"] => $person
$person.?age ? "has age" ! "no age"
# Result: "no age"
```

## Dict Assertion Halts on Extra Fields

A `:dict(...)` assertion names every key the dict may hold. A dict with an extra key halts `#TYPE_MISMATCH`.

```text
dict[a: 1, b: 2] -> :dict(a: number)
# Error: #TYPE_MISMATCH
```

**Fix:** Convert with `-> dict(...)` to drop the extra key, or name the key in the type.

```rill
dict[a: 1, b: 2] -> dict(a: number)
# Result: dict[a: 1]
```

See [Extra and Missing Dict Fields](topic-type-system.md#extra-and-missing-dict-fields) for the full table.

## List Index Out of Bounds

```text
["a", "b"] => $list
$list[5]
# Error: RILL-R009
```

**Fix:** Supply a default with `??` on the index, or check the length first. `.at(5)` without `??` halts the same way.

```rill
["a", "b"] => $letters
$letters[5] ?? "default"
# Result: "default"
```

```rill
["a", "b"] => $letters
$letters -> .len -> .gt(5) ? $letters[5] ! "default"
# Result: "default"
```

## Pipe Value (`$`) Outside Pipe

`$` refers to the current pipe value. Using it outside a pipe context produces an error.

**Fix:** Capture with `=>` when you need the value later.

```rill
"hello" => $greeting -> .upper
$greeting
# Result: "hello"
```

## Empty Collection Operations

Methods like `.head` and `.tail` error on empty collections.

```text
[] -> .head
# Error: Cannot get head of empty list
```

**Fix:** Check `.empty` first.

```rill
[] => $list
$list -> .empty ? "nothing" ! ($list -> .head)
# Result: "nothing"
```

## Spread Type Mismatch

List spread requires a list or tuple operand. Dict spread requires a dict operand.

```text
"hello" => $str
[...$str]
# Error: RILL-R002
```

**Fix:** Ensure the spread operand matches the container type.

```rill
"hello" -> .split("") => $chars
[...$chars]
# Result: list["h", "e", "l", "l", "o"]
```

## Function Parameter Count

Calling a function with wrong argument count produces an error.

```text
fn(a, b) { $a + $b } => $add
$add(1)
# Error: Expected 2 arguments, got 1
```

**Fix:** Pass the correct number of arguments, or use default parameters.

```rill
fn(a, b = 0) { $a + $b } => $add
$add(1)
# Result: 1
```

## A Block Argument Halts With an Arity Error

`seq`, `fan`, `filter`, and `sort` call their function with the element only. A block argument takes the parameters its body reads, so the body must read `$` and must not read `$@`.

```rill
list[1, 2] -> seq({ 5 })
# Error: RILL-R045
```

```rill
list[1, 2] -> seq({ $@ })
# Error: RILL-R044
```

`{ 5 }` reads nothing, so it takes no parameter and the element is an excess argument (RILL-R045). `{ $@ }` reads the accumulator, so it requires a second parameter that `seq` never supplies (RILL-R044).

**Fix:** Read `$`, or declare the parameters with `fn`.

```rill
list[1, 2] -> seq({ $ * 5 })
# Result: list[5, 10]
```

`fold` and `acc` call their function with two arguments. A function with fewer than two parameters halts RILL-R045, and a third required parameter halts RILL-R044. See [Collections](topic-collections.md) for the arity rules.

## A Collection Entry Holds a Block That a Read Does Not Select

A block written as a dict value or list element is held, not run. Selecting the entry with `$c.name`, `$c[key]`, or a dispatch pipe runs it, with `$` bound to the enclosing `$` for access and to the selector for dispatch. Iteration, `.values`, spread, equality, and interpolation select nothing, so they halt with `#TYPE_MISMATCH`.

```rill
dict[n: 2, double: { $.n * 2 }] => $d
$d -> $d.double
# Result: 4
```

```rill
dict[a: { 1 }] => $d
$d -> .values -> seq({ $ })
# Error: TYPE_MISMATCH
```

**Fix:** Select the entry by name, or write the entry as `fn { ... }` when you need a function value. See [Functions and Code Blocks](topic-closures.md) for held blocks and function values.

## Reserved Dict Keys

`keys`, `values`, and `entries` are reserved method names on dicts. Using them as keys produces errors.

```text
[keys: "test"]
# Error: Reserved key 'keys'
```

**Fix:** Choose a different key name.

```rill
[key_list: "test"] => $d
$d.key_list
# Result: "test"
```

## Debugging Tips

### Use `log` for Pipeline Inspection

`log` prints its input and passes the value through unchanged, so it works inline.

```rill
"hello" -> log -> .upper -> log -> .len
# Logs: "hello"
# Logs: "HELLO"
# Result: 5
```

### Use `json` to Inspect Structure

```rill
[name: "alice", scores: [90, 85, 92]] -> json -> log
# Logs: {"name":"alice","scores":[90,85,92]}
```

### Use `^type` to Check Types

```rill
[1, 2, 3] => $val
$val.^type.name -> log
# Logs: "list"
$val.^type.signature -> log
# Logs: "list(number)"
```

### Use Type Assertions to Validate

Insert `:type` assertions at pipe boundaries to catch unexpected types early.

```rill
[1, 2, 3] -> :list(number) -> fan({ $ * 2 })
# Result: list[2, 4, 6]
```

## Stream Pitfalls

### Re-Iterating a Consumed Stream

A stream can be iterated only once. Passing it to a second collection operator halts execution.

```text
use<ext:app> => $app
$app.llm_stream("hello") => $s
$s -> seq({ $ })
$s -> fan({ $ })
# Error: RILL-R002: Stream already consumed; cannot re-iterate
```

**Fix:** Consume the stream once and store results in a variable if you need the data again.

```text
use<ext:app> => $app
$app.llm_stream("hello") => $s
$s -> fold("", { $@ ++ $ }) => $full_text
$full_text -> log
$full_text -> .len -> log
```

### `yield` Outside a Stream Function

`yield` is a keyword scoped to stream function bodies. Using it outside that context is a parse error.

```text
"hello" -> yield
# Error: RILL-P: yield is not valid outside a stream function body
```

`yield` is also invalid inside a stored function defined within a stream body.

```text
fn():stream(number):number {
  fn { $ -> yield } => $fn
  $fn(1)
}
# Error: yield is not valid in stored function
```

**Fix:** Use `yield` only as a terminator in a pipe chain inside the stream function body directly.

```text
fn():stream(string):number {
  "first" -> yield
  "second" -> yield
  return 2
} => $producer
```

### Calling `$s()` Before Consuming the Stream

Calling `$s()` on a stream that has not been fully iterated triggers internal consumption. All chunks are consumed before the resolution value is returned. This prevents separate chunk processing afterward.

```text
use<ext:app> => $app
$app.llm_stream("hello") => $s
$s()    # forces internal consumption of all chunks
$s -> seq({ $ -> log })
# Error: RILL-R002: Stream already consumed; cannot re-iterate
```

**Fix:** Iterate chunks first, then call `$s()` for the resolution value.

```text
use<ext:app> => $app
$app.llm_stream("hello") => $s
$s -> seq({ $ -> log })
$s()    # safe: stream is closed, resolution is cached
```

### Stale Step Access with `.next()`

Manual stream iteration with `.next()` creates new step objects. Holding a reference to an old step and calling `.next()` on it halts execution.

```text
use<ext:app> => $app
$app.llm_stream("hello") => $s
$s.next() => $step1
$step1.next() => $step2
$step1.next()
# Error: RILL-R002: Stale step; this step is no longer current
```

**Fix:** Always reassign the step variable when advancing. Use `seq` for automatic iteration instead.

```text
use<ext:app> => $app
$app.llm_stream("hello") => $s
$s -> seq({ $ -> log })
```

`$s()` remains valid on stale steps. Only `.next()` fails when called on a non-current step.

## My Script Halted at an Access

An access on an invalid value halts execution. A common cause is a host function that returned an error.

A failed type assertion or a missing field also halts, and `guard` does not catch either one.

**Symptom:** Script stops mid-execution with no apparent syntax error.

**Fix:** For a failure no check could rule out, wrap the operation in `guard` and inspect the result.

```rill
guard { json(tuple[1]) } => $out
$out.! ? "halted: {$out.!message}" ! $out
# Result: "halted: tuples are not JSON-serializable"
```

For a missing field or a wrong type, check before the access with `.?field` or `:?type`:

```rill
dict[name: "alice"] => $user
$user.?age ? $user.age ! "unknown"
# Result: "unknown"
```

To find which operation halted, read `.!trace`:

```text
use<ext:app> => $app
guard { $app.fetch("https://api.example.com") } => $result
$result.!trace -> seq({ log("{$.kind} at {$.site}") })
```

Access halts on an invalid value are catchable. Script mistakes, `error "..."`, and `assert` propagate through `guard`; see [What Guard Catches](topic-error-handling.md#what-guard-catches).

## Why Is My Comment a Parse Error?

A `#` followed by a letter or `_` starts an atom, not a comment. A comment needs a space after `#`. Both examples below halt with RILL-P024.

```rill
# Error: atom followed by trailing tokens
list[1, 2] -> .len #count
```

```rill
# Error: atom followed by trailing tokens
#TODO fix this later
```

**Cause:** `#count` and `#TODO` lex as atoms, and the tokens after them are not valid syntax.

**Fix:** Put a space after `#`, and leave two spaces before an inline comment:

```rill
list[1, 2] -> .len  # count
# Result: 2
```

A lone `#todo` on its own line runs silently as a discarded atom statement. The checker warns with `ATOM_DISCARDED`.

## Why Does Comparing `.!code` to `#MY_CODE` Halt?

Atoms compare by name, and names are case-sensitive. `#MY_CODE` is a valid atom, but no halt carries a code outside the core error set, so a comparison against it halts instead of returning false.

```rill
guard { json(tuple[1]) } => $r
# Error: #TYPE_MISMATCH
($r.!code == #MY_CODE)
```

**Cause:** `#MY_CODE` is not in the core error set, which `.!code` treats as closed. The comparison halts `#TYPE_MISMATCH`, so a misspelled or invented code cannot silently take the wrong branch. Inside `on:`, the same name is a parse error:

```text
# Error: RILL-P004 '#MY_CODE' is not a core error code
guard(on: #MY_CODE) { $app.fetch($url) }
```

**Fix:** Compare against a name from the core error set. Hosts report domain detail in the sidecar `raw` field, so read it with `.!field`, for example `$result.!reason`.

Use `.!` to test validity without comparing atoms:

```rill
"hello" => $val
guard { $val.upper } => $result
$result.! ? "invalid" ! "valid"
# Result: "valid"
```

Common core error codes: `#TIMEOUT`, `#AUTH`, `#FORBIDDEN`, `#RATE_LIMIT`, `#QUOTA_EXCEEDED`, `#UNAVAILABLE`, `#NOT_FOUND`, `#CONFLICT`, `#INVALID_INPUT`, `#PROTOCOL`, `#DISPOSED`, `#TYPE_MISMATCH`, `#R001`, `#R999`, and the `#RILL_R###` family. See [Built-in Atoms and the Core Error Set](topic-error-handling.md#built-in-atoms-and-the-core-error-set) for the full list. `#ok` is a runtime sentinel, not an error code. `$r.!code == #ok` tests for a valid value, though `.!` is shorter.

To convert an atom to its string name:

```rill
#TIMEOUT -> string
# Result: "TIMEOUT"
```

## Guard Did Not Catch My Error

`guard` catches **catchable** halts only: those no probe, comparison, or reading of the source could have ruled out. Limit halts, `error`, and `assert` are also never caught. See [What Guard Catches](topic-error-handling.md#what-guard-catches).

```text
# Non-catchable halt — propagates through guard
guard { error "fatal" }
# Error: non-catchable halt from 'error' propagates
```

**Cause 1:** The script has a mistake, such as a type error, a missing field, or division by zero:

```rill
# Error: RILL-R002
guard { 1 / 0 }
```

**Cause 2:** The halt originated from `error "..."` or `assert`. These are intentional escalations, not recoverable failures. Limit halts and host contract violations also escape.

**Cause 3:** A filtered `guard(on: #CODE)` or `guard(on: list[#CODE, ...])` did not match the actual error code. Non-matching codes propagate.

```text
use<ext:app> => $app
guard(on: #TIMEOUT) {
  $app.fetch("https://api.example.com")
  # If this returns #AUTH, the halt propagates — not caught
}
```

**Fix for cause 1:** Check before the operation runs:

```rill
0 => $n
($n == 0) ? 0 ! (10 / $n)
# Result: 0
```

**Fix for cause 2:** Remove `guard` — the script must stop. If the failure is expected, do not use `error "..."` to produce it. Use `ctx.invalidate` from the host instead.

**Fix for cause 3:** Widen the filter or remove it to catch all catchable codes.

```rill
"hello" => $val
guard { $val.upper } => $out
$out.!
# Result: false
```

The filter is optional. Without it, `guard` catches every catchable halt. A written `guard(on: list[])` is a parse error, and a computed empty list halts `#INVALID_INPUT`; neither is a catch-all. Options in angle brackets, such as `guard<on: #AUTH>`, are a parse error (`RILL-P025`); write `guard(on: #AUTH)`.

## Why Does `ns::fn()` Fail to Parse?

The namespaced host-call form `ns::fn()` was removed. A script that uses it halts at parse time with RILL-P012 and the message "Syntax removed".

```text
math::add(1, 2)  # Error: RILL-P012 Syntax removed
```

The pipe-target form fails the same way:

```text
"hello" -> str::upper  # Error: RILL-P012 Syntax removed
```

Bind the extension with `use<ext:name>`, then call its members through the variable:

```rill
use<ext:math> => $math
$math.add(1, 2)
# Result: 3
```

Nested namespaces become nested dict members, so `io::file::read` is `$io.file.read` after `use<ext:io> => $io`.

## See Also

| Document | Description |
|----------|-------------|
| [Error Reference](ref-errors.md) | All error codes with causes and resolutions |
| [Error Handling](topic-error-handling.md) | guard, retry, `.!`, and status probes |
| [Types](topic-types.md) | Type rules and value semantics |
| [Design Principles](topic-design-principles.md) | Why rill works this way |
| [Guide](guide-getting-started.md) | Beginner-friendly introduction |
