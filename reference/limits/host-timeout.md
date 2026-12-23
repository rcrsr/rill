---
id: host-timeout
title: Host timeout
status: normative
since: 0.24.0
issues: [739, 749]
grammar: []
errors: [RILL-R012]
depends: [halt, invocation, guard]
tests: [limits.test.ts]
---

# Host timeout

The host timeout is a time bound, in milliseconds, that the host sets on each host function call
when it creates the runtime.

## Evaluation

r[host-timeout.expiry] A host call past the host timeout halts RILL-R012
With a host timeout of N milliseconds, a call by name to a host function that has not returned after
N milliseconds MUST halt with RILL-R012. The halt MUST NOT wait for the host function to return.

r[host-timeout.selected-call] The host timeout bounds a host call however it is reached {pending #749}
A call to a host function reached through a field, a variable, or a pipe target MUST be bounded as a
call by name is (`host-timeout.expiry`): `$app.fetch($url)` halts with RILL-R012 when it expires.

r[host-timeout.within] A host call that returns in time is unaffected
A host function call that returns before the host timeout elapses MUST yield its result.

r[host-timeout.unset] With no host timeout, a host call runs until it returns
When the host sets no timeout, a host function call MUST NOT halt for its duration.

r[host-timeout.script-function] A script function is not bounded by the host timeout
A call to a function the script defines MUST NOT halt for its duration, even when it runs longer
than the host timeout.

r[host-timeout.built-in] A built-in is not bounded by the host timeout {pending #739}
A call to a built-in function or operator MUST NOT halt for its duration, even when it runs longer than
the host timeout. A host function called inside it MUST be bounded on its own (`host-timeout.expiry`).

r[host-timeout.stream-pull] Each wait on a host stream is one host call {pending #739}
A wait for the next chunk of a stream a host function returned, and a wait for its resolution, MUST
each be bounded as one host function call, with its own N milliseconds. A stream whose chunks each
arrive in time MUST NOT halt, however long it runs in all.

## Interactions

A `timeout` block bounds its body, host calls included, with its own limits
(`construct-options.timeout-total-expiry`). `guard` and `retry` recover RILL-R012 as they recover
any catchable halt (`guard.catch`).

## Errors

| Condition | Error | Catchable |
|-----------|-------|-----------|
| A host function call outlasts the host timeout (`host-timeout.expiry`) | RILL-R012 | Yes |

## Notes

The host option is `timeout` on the runtime options. Probed at 93e55c14, a value above
2147483647, a zero, or a negative value makes every host call halt RILL-R012 within 1 ms (#697).

The host timeout also bounds built-in functions such as `seq`, `fold`, and `take`, but not
loops, methods, or script functions. `host-timeout.built-in` ends that (#739).

An annotation `^(timeout: N)` on a call does not change the host timeout.

`dispose()` waits up to 5000 ms for host calls in flight, then completes. A call made after it
halts `#DISPOSED`.
