# CAL-01A · Create and read an event

| | |
|---|---|
| Release | v0.1, wave 3 |
| Status | In progress |
| Lead | Opus 5.6 |
| Implementer | API developer, Sonnet 5.6 |
| Depends on | PREF-01A |
| Paths | `apps/api/**` |

## Goal

A person can save a timed event exactly once, and read it back.

Read first: [Wave 3 design](../design/wave-3-first-event.md) sections 3 to 6 and 9, [Architecture](../ARCHITECTURE.md) sections 4 and 5, [ADR 0002](../adr/0002-local-time-is-the-record.md), and [`contracts/openapi.yaml`](../../contracts/openapi.yaml).

## In scope

1. `POST /items` and `GET /items/{id}`.
2. `V007__items.sql` and `V008__item_requests.sql`. `V007` also adds a unique constraint on `categories (owner_id, id)`, which the foreign key needs.
3. Deleting a category detaches its events, as the design says.
4. `shared.RegionZone`: move the name check out of `AccountZone`, so that both modules use it. Settings behave exactly as before.

No new dependencies.

## Not in scope

`GET /occurrences` (CAL-02A), changing or deleting items, all-day items, other types, choosing the later of two repeated hours.

## Method contracts

As in Architecture section 5 and the design, section 9. Where they differ, the design is right.

- `CreateItemService.create` follows the order in Architecture section 4: claim, category, rules, insert, complete.
- `SourceTime.instant()` never fails, even if the clock rules changed after saving. `ZonedDateTime.ofLocal(local, zone, offset)` does this.

## Rules that are easy to miss

- **`SourceTime.of` is strict, `instant()` is lenient.** Only the first refuses a skipped time.
- **The end is stored as a duration in minutes** between the two instants, not as a clock reading. `endLocal` in an answer is worked out from it.
- **Times are whole minutes.** Other seconds are `INVALID_FORMAT`. Unreadable text such as `banana` is 400.
- **Several bad fields** are reported together. The order of time checks: each time exists, then end after start.
- **An unknown category** and someone else's give the same `UNKNOWN` on `categoryId`. A foreign key error at insert, because the category was deleted in the same moment, gives that answer too.
- **The digest** covers every field exactly as it was sent, before trimming or filling in defaults. Separate the fields so that moving text from one to another changes it.
- **A key's record and its item commit together.** Any refusal or failure leaves neither.
- **A replay** is found by the unique key, not by reading first. If its item is gone, answer `ALREADY_SAVED`.
- **Old keys:** a save first deletes that owner's keys older than 24 hours, using the injected `Clock`.
- **Titles are private.** They must not appear in logs. Records that hold one override `toString`.

## Acceptance

| # | Given | When | Then |
|---|---|---|---|
| 1 | Sam's "School" category | Sam saves the contract's example | 201 with `Location`, `ETag` and the item. `startAt` is `2027-01-04T09:00:00-07:00`, and workload is true |
| 2 | That item | `GET` its `Location` | The same body and `ETag` |
| 3 | A saved item | The same key and details are sent again | The same 201 body and id. One item exists |
| 4 | Two identical requests at the same moment | | Both answer 201 with one id. One item exists |
| 5 | A saved item | The same key arrives with another title | 409 `ALREADY_SAVED`. Nothing changes |
| 6 | A refused save, with an empty title | The same key is sent with a title | 201 |
| 7 | A failure after the item is inserted | Sam saves | 500. Neither item nor key exists, and the same key then works |
| 8 | Sam's item and key | Ana reads the item, and saves with the same key | 404 as for a missing item. Her own item is saved |
| 9 | Sam's category, a random id, and a category that was deleted | Ana saves with each | The same 422 `UNKNOWN` on `categoryId` |
| 10 | Toronto, 02:30 on 14 March 2027 | It is the start, then the end | 422 `TIME_DOES_NOT_EXIST` on that field, suggesting `2027-03-14T03:30` |
| 11 | Toronto, 00:30 to 01:30 on 7 November 2027 | Sam saves | One hour, using the earlier 01:30 |
| 12 | End equal to start, or before it | Sam saves | 422 `NOT_AFTER_START` on `endLocal` |
| 13 | Title of 256 characters, zone `+02:00`, year 1999, seconds of 30 | Sam saves | 422 naming each field |
| 14 | An event in "School" | Sam deletes the category | The event remains with no category, its workload setting unchanged and a new `ETag` |
| 15 | An event being saved in "School" | "School" is deleted at the same moment | No 500. Any saved event has no category |
| 16 | A stored 09:00 event | The zone's rules change, supplied by the test | It is still 09:00, with the same duration |
| 17 | A key from 25 hours ago | Sam saves another event | The old key is gone |
| 18 | Two overlapping events | Both are saved | Both succeed |
| 19 | No login, no CSRF header, no key, or a key that is not a UUID | `POST /items` | 401, 403, 400 and 400 |

## Commands and return

As in [ID-01A](ID-01A.md). Do not commit.
