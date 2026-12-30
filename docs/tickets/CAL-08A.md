# CAL-08A · The recurrence calculation

| | |
|---|---|
| Release | v0.1, wave 4 |
| Status | Ready |
| Lead | Opus 5.6 |
| Implementer | API developer, Sonnet 5.6 |
| Depends on | ENV-01A |
| Paths | `apps/api/**` |

## Goal

A pure calculation: a rule and a range of dates go in, dates come out. Nothing uses it until wave 5.

Read first: [Wave 4 design](../design/wave-4-everyday-editing.md) section 8, and `domain.recurrence` in [Architecture](../ARCHITECTURE.md) section 2.

## In scope

`RecurrenceRule` and `Frequency` in `com.getshitdone.calendar.domain.recurrence`, with their tests. If no boundary rule stops that package from importing item classes, add one with a bad example, as for the others.

No new dependencies, endpoints, tables or Spring classes.

## Method contracts

```java
record RecurrenceRule(LocalDate first, Frequency every, int interval, Set<DayOfWeek> weekdays,
    Integer monthDay, LocalDate until, Integer count)

/** In order. {@code to} is not included. */
List<LocalDate> datesIn(LocalDate from, LocalDate to)
```

The constructor refuses a rule that breaks the table below, with a `Failure` naming every wrong field, so that an invalid rule cannot exist.

| Field | Rule |
|---|---|
| `interval` | 1 to 999 |
| `weekdays` | Weekly only, and at least one. Copied, so that a caller cannot change it later |
| `monthDay` | Monthly only, 1 to 31 |
| `until`, `count` | At most one of them. `until` is included and not before `first`. `count` is 1 to 9,999 |
| `first` | Fits the rule: one of the weekdays, or the day of the month |

## Rules that are easy to miss

- **Months without the day are skipped**, and do not use up the count. The 31st, 4 times from January 2027: January, March, May, July.
- **"Every 2 weeks" counts weeks from Monday.** With Monday and Wednesday, starting on a Wednesday, the next date is Monday 12 days later, not 5.
- **A distant range is reached by arithmetic**, not by walking from `first`. Monthly rules with a count may walk the months, since there are at most 1,200 in a century.
- **A range before `first`, after the end, or empty** gives an empty list. A range that ends before it starts is a programming mistake: `IllegalArgumentException`.
- **No zones, no clock, no items.**

## Acceptance

| # | Given | When | Then |
|---|---|---|---|
| 1 | Weekly on Monday from 4 January 2027, 4 times | January, then February | 4, 11, 18 and 25 January, then nothing |
| 2 | The same rule | 11 to 19 January | 11 and 18 January |
| 3 | Every 2 weeks on Monday and Wednesday, from Wednesday 6 January | January | 6, 18, 20 January |
| 4 | The 31st, 4 times, from 31 January | The year | 31 January, March, May, July |
| 5 | The 29th from 29 January 2027 | February 2027, then February 2028 | Nothing, then 29 February |
| 6 | `until` equal to a date, and the day before it | | The date is included, then not |
| 7 | Every 3 days from 30 December 2027 | The new year | 30 December, 2, 5 January |
| 8 | Each broken rule, and several at once | It is built | Every wrong field is named |
| 9 | Thousands of random rules and ranges, from a fixed seed | Compared with a slow version in the test that walks day by day | They agree. A failure prints the rule |
| 10 | Daily from 1 January 2000 | One week in 2099 | Seven dates, without walking the 36,000 before it. Prove it by a means other than a stopwatch, or say how you checked it |

## Commands and return

As in [ID-01A](ID-01A.md). Do not commit.
