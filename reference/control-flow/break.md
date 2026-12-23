---
id: break
title: Break and return
status: normative
since: 0.24.0
issues: [686, 701, 756]
grammar: [chain-terminator]
errors: [RILL-P006, RILL-R002]
depends: [loop]
tests: [loops.test.ts]
---

# Break and return

`break` ends the innermost loop or `seq`/`acc` early, and `return` ends the innermost body
early; neither is a halt.

## Syntax

```ebnf
chain-terminator = "break" | "return" | "yield" ;
```

```text
break           end the loop, with the current $
v -> break      end the loop, with v
v -> return     end the body, with v
v -> yield      emit v as a chunk of the stream function
```

## Evaluation

r[break.loop] break ends a while or do loop with its value
`v -> break` inside a `while` or `do` body MUST end the loop, and the loop MUST yield `v`. A bare
`break` MUST yield the current `$`.

r[break.seq] break ends seq and acc with the results so far
`break` inside a `seq` or `acc` function MUST end the iteration, and the operator MUST yield the
results collected before the breaking element. The value piped into `break` MUST be discarded.

r[break.nested] break passes through code blocks
A `break` inside a code block nested in a loop body MUST end that loop.

r[break.function] break stops at a function call {pending #686}
A `break` in a function body that no loop, `seq`, or `acc` inside that body catches MUST halt with
RILL-R002 when the function is called, and MUST NOT end a loop outside the function. A function
passed to an operator is that operator's body (`break.seq`), and a held block is a code block
(`break.nested`).

r[break.unsupported] break is rejected where nothing can catch it
`break` inside `fan`, `filter`, or `fold`, or outside any loop, MUST halt with RILL-R002.

r[break.no-dollar] A misplaced break halts before $ is read {pending #701}
`break` where nothing can catch it MUST halt with RILL-R002 whether or not `$` is bound.

r[break.yield] yield emits a chunk of the enclosing stream function
`v -> yield` MUST emit `v` as the next chunk of the stream function whose body holds it, from inside a
block, a loop, or an operator's block argument too, and the body MUST continue.

r[break.yield-ahead] A stream body runs at most one chunk ahead {pending #756}
A stream function body MUST wait at each `yield` until the reader takes that chunk, and then MUST run
no further than the next `yield`. A reader that stops early MUST NOT let the body run on.

r[break.yield-outside] yield outside a stream function is rejected
`yield` in a script, or in a function that does not declare a stream outer, MUST be rejected with
RILL-P006. A function literal inside a stream function is a function of its own.

r[break.other-operators] break is rejected in the other operator functions
`break` inside a function passed to `sort`, `start_when`, `stop_when`, or `iterate` MUST halt with
RILL-R002.

r[break.return-target] return ends the innermost body
`v -> return` MUST end the innermost function body, collection operator call, held block, or pipe
target, head, parenthesized, or operand block with `v`. An operand block is an operand of an
arithmetic, comparison, or logical operator, so `true && { true -> return }` ends only that block.
A construct body (`code-block.construct`) and a `??` fallback block MUST pass it on, the body of an
async `pass` aside, so `true ? { 1 -> return } ! 2` and `"" ?? { 1 -> return }` end the body around
them. At the top level it ends the script (`statement.return`).

r[break.return-each] return in an operator function ends one call
`return` inside a function passed to `seq`, `fan`, or another collection operator MUST end that
call only, and the operator MUST continue with the next element.

r[break.not-halt] break and return are not halts
Recovery MUST NOT catch `break` or `return`. Both pass through `guard`, `retry`, and a `pass` that is
not async to the construct they end.

## Errors

| Condition | Error | Catchable |
|-----------|-------|-----------|
| `break` in `fan`, `filter`, `fold`, or outside a loop | RILL-R002 | No |
| `break` in `sort`, `start_when`, `stop_when`, or `iterate` | RILL-R002 | No |
| `yield` outside a stream function | RILL-P006 | No |

## Examples

```rill
0 -> while (true) do {
  ($ + 1) -> ($ > 3) ? break ! $
}
# Result: 4
```

```rill
list["a", "b", "c"] -> seq({
  ($ == "c") ? break
  $
})
# Result: list["a", "b"]
```

```rill
list[1, 2] -> seq({ $ -> return })
# Result: list[1, 2]
```

```rill
fn(x: string) {
  $x ?? { "none" -> return }
  "got {$x}"
} => $f
list[$f(""), $f("a")]
# Result: list["none", "got a"]
```

```rill
# Error: break not supported in fan
list[1, 2] -> fan({ break })
```

```rill pending=686
fn(x) { $x -> break } => $f
# Error: break does not leave the function
0 -> while (true) do { $f(7) }
```

## Notes

`break.return-body` is superseded by `break.return-target`, which no longer ends a construct body.
