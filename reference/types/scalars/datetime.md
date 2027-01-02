---
id: datetime
title: Datetimes
status: normative
since: 0.24.0
issues: [688, 692, 726, 727, 748]
grammar: []
errors: [INVALID_INPUT, RILL-R001, RILL-R002, TYPE_MISMATCH]
depends: [notation, halt, type-value]
tests: [datetime.test.ts, type-assertions.test.ts]
---

# Datetimes

A datetime is an immutable instant, stored as milliseconds since the Unix epoch in UTC.

## Evaluation

r[datetime.value] A datetime is one UTC instant
A datetime MUST denote one instant. It carries no offset and no timezone name.

r[datetime.from-string] datetime of an ISO 8601 string parses the string
`datetime(s)` MUST accept the date `YYYY-MM-DD`, alone or followed by a time: `T`, `HH:MM`, optional
`:SS`, an optional fraction of 1 to 3 digits after the seconds, and an optional `Z` or `+HH:MM` or
`-HH:MM` offset. The year MAY be a sign and six digits. `datetime("2026-03-13T00:00:00Z")` MUST yield
that instant.

r[datetime.from-offset] A string with an offset converts to UTC
`datetime("2026-03-13T02:00:00+02:00")` MUST yield `2026-03-13T00:00:00.000Z`.

r[datetime.from-naive] A string with a time and no offset reads as UTC
`datetime("2026-03-13T02:00:00")` MUST yield `2026-03-13T02:00:00.000Z`.

r[datetime.negative-zero] The year -000000 halts {pending #727}
A string whose year is written `-000000` MUST halt with `#INVALID_INPUT`.

r[datetime.signed-year] A signed year has six digits {pending #748}
A string whose year is a sign and any count of digits other than six MUST halt with
`#INVALID_INPUT`, with or without a time. `datetime("-2026-03-13")` halts.

r[datetime.from-date] A date-only string denotes midnight UTC
`datetime("2026-03-13")` MUST yield `2026-03-13T00:00:00.000Z`.

r[datetime.from-pipe] A string piped into datetime parses as the argument does {pending #726}
`s -> datetime` with a string `s` MUST yield what `datetime(s)` yields and MUST halt as it halts
(`datetime.invalid`).

r[datetime.from-components] datetime of named components builds an instant
`datetime(...dict[year: 2026, month: 3, day: 13])` MUST yield midnight UTC of that date.
`year`, `month`, and `day` are required.

r[datetime.optional-fields] The time components default to zero
`hour`, `minute`, `second`, and `ms` MAY follow `year`, `month`, and `day`, and each MUST
default to 0.

r[datetime.from-unix] datetime of a unix count reads milliseconds
`datetime(...dict[unix: 0])` MUST yield the instant at the epoch. The count is in milliseconds.

r[datetime.whole-ms] A datetime holds a whole number of milliseconds {pending #688}
A unix count that is not an integer MUST halt with `#INVALID_INPUT`. `datetime(...dict[unix: 1.5])`
halts.

r[datetime.invalid] A string in another form halts
A string that `datetime.from-string` does not accept, a signed year of another length aside, MUST
halt with `#INVALID_INPUT`, other ISO 8601 forms such as `"20260313"` and `"2026-03"` included.

r[datetime.missing-field] A missing required component halts
A named-component call that omits `year`, `month`, or `day` MUST halt with `#INVALID_INPUT`.

r[datetime.out-of-range] A component out of range halts
A component outside its range, a date that does not exist, and an hour of 24 MUST halt with
`#INVALID_INPUT`. `month: 13` and `month: 2, day: 30` halt.

r[datetime.no-argument] A call with no arguments halts
`datetime()` MUST halt with `#INVALID_INPUT`.

r[datetime.wrong-type] A first argument that is not a string halts
`datetime(5)` MUST halt with `#TYPE_MISMATCH`.

r[datetime.unknown-key] An unknown component name halts
A spread key that names no parameter MUST halt with RILL-R001.

r[datetime.component-type] A component that is not a number halts
A named component or a unix count that is not a number MUST halt with `#TYPE_MISMATCH`.
`datetime(...dict[year: "2026", month: 3, day: 1])` halts.

r[datetime.one-form] A call takes one form of input
A string argument followed by a second argument, a string with named components, and a unix
count with `year`, `month`, or `day` MUST halt with `#INVALID_INPUT`.

r[datetime.unix-alone] A unix count takes no other component {pending #692}
A unix count with any other component, `hour`, `minute`, `second`, and `ms` included, MUST halt with
`#INVALID_INPUT`.

r[datetime.print] A datetime prints as UTC ISO 8601
A datetime MUST print as `YYYY-MM-DDTHH:MM:SS.mmmZ`, with milliseconds always present.

r[datetime.equality] Two datetimes are equal when they denote the same instant
`==` between two datetimes MUST yield true exactly when both hold the same millisecond count,
whatever form built them.

r[datetime.ordering] Datetimes order by instant
`<`, `>`, `<=`, and `>=` between two datetimes MUST compare their instants.

## Interactions

Equality against a non-datetime value follows `equality.no-overlap`.

r[datetime.no-arithmetic] A datetime is not a number
An arithmetic operator with a datetime operand MUST halt with RILL-R002. Ordering a datetime
against a non-datetime MUST halt with RILL-R002.

r[datetime.membership] Only a datetime satisfies datetime
A datetime MUST satisfy `:datetime`. A value of any other type MUST halt `:datetime` with
`#TYPE_MISMATCH`.

## Errors

| Condition | Error | Catchable |
|-----------|-------|-----------|
| A string does not parse, an integer `year` is past its range, or the components combine to an instant past the datetime range | `#INVALID_INPUT` | Yes |
| A `unix` count is past the datetime range (`value-size.datetime`) | `#INVALID_INPUT` | Yes |
| Another component is invalid or missing, or there is no argument | `#INVALID_INPUT` | No |
| A `unix` count is not an integer (`datetime.whole-ms`) | `#INVALID_INPUT` | No |
| A call mixes the string, component, and unix forms | `#INVALID_INPUT` | No |
| The first argument is not a string, or a component is not a number | `#TYPE_MISMATCH` | No |
| A spread key names no parameter | RILL-R001 | No |
| A datetime is ordered against a non-datetime or used in arithmetic | RILL-R002 | No |
| A non-datetime is asserted as `:datetime` | `#TYPE_MISMATCH` | No |

## Examples

```rill
datetime("2026-03-13T02:00:00+02:00") -> "{$}"
# Result: "2026-03-13T00:00:00.000Z"
```

```rill
datetime(...dict[year: 2026, month: 3, day: 13]) == datetime("2026-03-13")
# Result: true
```

```rill
datetime("2026-03-13") < datetime("2026-03-14")
# Result: true
```

```rill pending=688
# Error: #INVALID_INPUT
datetime(...dict[unix: 1.5])
```

```rill
# Error: a datetime is not a number
datetime("2026-03-13") + 1
```

## Notes

The component, formatting, and arithmetic methods are stated in the built-in methods chapter,
one concept per method, such as `datetime.iso`, `datetime.add`, and `datetime.diff`, with the
calendar rules they share in `datetime-calendar`. `now()` is stated in `now`.

The core stores UTC only. IANA timezone names are outside the language.
