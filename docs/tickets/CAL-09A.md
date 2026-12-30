# CAL-09A · All-day items, blocks and reminders

| | |
|---|---|
| Release | v0.1, wave 4 |
| Status | Ready |
| Lead | Opus 5.6 |
| Implementer | API developer, Sonnet 5.6 |
| Depends on | CAL-03A |
| Paths | `apps/api/**` |

## Goal

An item can be an event, a Work Block, a Free Block or a reminder. Events and reminders can be all-day.

Read first: [Wave 4 design](../design/wave-4-everyday-editing.md) sections 4 and 6, and `NewItem`, `ItemChange`, `Item`, `Occurrence` and `/occurrences` in [`contracts/openapi.yaml`](../../contracts/openapi.yaml).

## In scope

1. The four kinds, all-day items and reminders at a time, when creating, changing, reading, undoing and listing.
2. Changing `type`.
3. `V010__kinds.sql`: `all_day`, and checks that allow only the shapes below.

No new dependencies.

## Not in scope

Travel, notifications, ticking off a reminder, repeating items, anything that uses the availability or workload settings.

## How each shape is stored

| Shape | `start_local` | `timezone`, `start_offset_seconds` | `duration_minutes` |
|---|---|---|---|
| With a start and an end | The clock reading | Set | More than 0 |
| Reminder at a time | The clock reading | Set | 0 |
| All-day | Midnight of the first day | Null | Whole days, 1,440 each |

`findNear` and its index then work for all three. Check that its margin is still right for all-day items.

## Rules that are easy to miss

- **`Timing` is sealed**, as in the design, and `CalendarItem` holds one. Let the compiler find what must handle each shape. No `default` branch that hides a missing one.
- **An all-day item has no time zone.** It overlaps the dates asked for by comparing dates, never instants. 5 January is on 5 January for a device in Kiritimati, Vancouver and `Etc/GMT+12`.
- **A reminder at a time** is on a window that starts exactly then, and not on one that ends exactly then. `TimedRange` still refuses an empty range.
- **Order:** by start. An all-day item comes before whatever has a time on its first day in the zone asked for. The order must be complete, so that two reads agree.
- **The settings that a kind fixes** ignore what is sent, without an error: blocks always block availability, a Free Block never counts, a reminder does neither.
- **The others**, when not stated: what is sent, then the category, then the kind. A Work Block without a category counts. An all-day event does not block.
- **Taken afresh** when its reason changes: workload when the category or kind changes, availability when the kind or `allDay` does.
- **Sending any field that says when replaces all six.** `allDay` omitted means false.
- **Changing `type` alone** keeps when it is, or is `NOT_ALLOWED` on `type`.
- **`NOT_ALLOWED`** names each field that the kind does not have. It is a new field error code.
- **The digest for saving once** must not change for a request without the new fields.
- **Undo across an upgrade.** If a migration adds a required column without a value for old undo records, using one that is seconds old fails. Make `V010` empty `undo_records`: they last 40 seconds, and an undo that has gone is refused politely.
- **Existing rows** stay valid and unchanged.

## Acceptance

| # | Given | When | Then |
|---|---|---|---|
| 1 | An all-day event from 5 to 6 January (`endDate` 7 January) | 4, 5, 6 and 7 January are each read, from Kiritimati, Vancouver and `Etc/GMT+12` | It is on the 5th and 6th only, everywhere, with the same dates and no times |
| 2 | A Work Block and a Free Block | Each is saved with and without a category, stating the opposite of each fixed rule | The table in design section 4 holds |
| 3 | A reminder at 09:00 | Windows that start and end at that moment are read | Only the first has it. `endAt` is null |
| 4 | An all-day reminder of one day, then of two | Each is saved | 201, then `OUT_OF_RANGE` on `endDate` |
| 5 | Every kind, with each field it does not have, and without each it needs | Each is saved | `NOT_ALLOWED` or `REQUIRED` on that field, all reported together |
| 6 | An event with times | It becomes all-day, then has times again | The answers follow the contract, and availability is taken afresh each time |
| 7 | An event with times | Only `type` changes, to a Work Block, then to a reminder | 200, then `NOT_ALLOWED` on `type` |
| 8 | An event with times in "School" | It becomes an all-day reminder in one change, then that is undone | Every column but the version is as before |
| 9 | One day with an all-day event, a reminder at 00:00 and an event at 00:00 | The day is read | The all-day event is first |
| 10 | An all-day event of 60 days | A week in its middle is read | It is there |
| 11 | Rows that break the storage table, written directly | | The database refuses each |
| 12 | Events, categories and keys saved by `V009`, and an undo record | `V010` runs | Every item reads as before, the keys replay, and the undo is 409 |
| 13 | An all-day event | Any zone's rules change, supplied by the test | Its dates stay |
| 14 | `startDate` in 1999, `endDate` equal to `startDate`, `2027-02-30` | Each is saved | `OUT_OF_RANGE`, `NOT_AFTER_START`, 400 |

## Commands and return

As in [ID-01A](ID-01A.md). Do not commit.
