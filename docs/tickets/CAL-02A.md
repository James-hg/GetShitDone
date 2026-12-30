# CAL-02A · Occurrences in a date range

| | |
|---|---|
| Release | v0.1, wave 3 |
| Status | Waits for CAL-01A |
| Lead | Opus 5.6 |
| Implementer | API developer, Sonnet 5.6 |
| Depends on | CAL-01A |
| Paths | `apps/api/**` |

## Goal

One read path tells Today and Calendar what appears between two dates.

Read first: [Wave 3 design](../design/wave-3-first-event.md) sections 5, 6 and 9, [ADR 0002](../adr/0002-local-time-is-the-record.md), and `/occurrences` in [`contracts/openapi.yaml`](../../contracts/openapi.yaml).

## In scope

`GET /occurrences`, and `OccurrenceQuery` as `calendar`'s public interface. No migration and no new dependencies.

## Not in scope

Repeating events, changing or deleting items, anything in `apps/web`.

## Rules that are easy to miss

- **The database may return too many, never too few.** It takes `start_local < to + 2 days` and `start_local + duration > from - 2 days`, and Java filters exactly. Two days, because zones can be 26 hours apart. The duration, because a long event may have started weeks ago.
- **Compare instants**, using the first moment of a date in the requested zone. That is not always midnight.
- **`startAt` and `endAt` are written in the requested zone**, always with seconds.
- **The limit counts exact results.** Refuse more than 5,000. Do not cut them short. Read in steps and stop at the 5,001st exact result, so that memory stays bounded.
- **`occurrenceKey`** is `once` for now.

## Acceptance

| # | Given | When | Then |
|---|---|---|---|
| 1 | "Java lecture" on 4 January 2027 | The week from 4 to 11 January is asked for, in Vancouver | It appears once, at `2027-01-04T09:00:00-07:00` |
| 2 | The same | The week is asked for in Toronto | `startAt` is `2027-01-04T11:00:00-05:00`, and `startLocal` is still 09:00 |
| 3 | An event from 23:00 to 01:00 | Each of its two days is asked for alone | It appears in both, once each |
| 4 | An event ending at midnight, and one starting at midnight | The day between them is asked for | Neither appears |
| 5 | Events near the edges, in `Pacific/Kiritimati` and `Etc/GMT+12` | The week is asked for in each other's zone | Exactly those that overlap appear |
| 6 | An event at 01:00 on 12 January 2027 in `Pacific/Kiritimati` | 4 to 11 January is asked for in `Etc/GMT+12` | It appears. It starts an hour before the range ends |
| 7 | An event lasting ten days | A day in its middle is asked for | It appears |
| 8 | Sam's events | Ana asks for the same week | None of them appear |
| 9 | Several events | | Ordered by start, then end, then title |
| 10 | 62 days, then 63, 0 and -1 | | 200, then 422 `OUT_OF_RANGE` on `to` |
| 11 | Zone `+02:00`, a date that is not a date, a missing parameter | | 422 on `zone`, 400 and 400 |
| 12 | 5,000 events, then 5,001 | | 200 with all, then 422 `TOO_MANY_RESULTS` |
| 13 | Toronto on 14 March and 7 November 2027 | The day is asked for | Events at its edges are right, though the day has 23 or 25 hours |
| 14 | Nobody is logged in | | 401 |

## Commands and return

As in [ID-01A](ID-01A.md). Do not commit.
