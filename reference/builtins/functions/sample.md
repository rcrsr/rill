---
id: sample
title: sample
status: normative
since: 0.24.0
issues: [685]
grammar: []
errors: []
depends: [time-domain]
tests: [throttling.test.ts]
---

# sample

`sample` keeps the latest chunk of an iterator or a stream at each interval of a duration.

## Evaluation

r[sample.last] sample keeps the last chunk
The result of `sample` over a source with chunks MUST end with the source's last chunk.

r[sample.interval] sample keeps the last chunk of each interval {pending #685}
For a nonzero `d`, `sample(d)` MUST divide the time the source runs into consecutive intervals of
length `d` and keep the last chunk that arrives in each (`time-domain.arrival`). An interval in
which no chunk arrives MUST add nothing.

r[sample.first-interval] The first interval starts at the first arrival {pending #685}
The first interval MUST start when the first chunk arrives.

r[sample.zero] A zero duration keeps every chunk {pending #685}
`sample(duration("0ms"))` MUST yield every chunk of the source.

## Interactions

The sources, the result, and the duration argument are stated in `time-domain`.

## Examples

```rill
range(0, 3) -> sample(duration("10ms"))[-1]
# Result: 2
```
