# Wave 3 design: your first event

**Status:** accepted by James · 29 December 2026 · Covers ARCH-14, and the wave 3 parts of ARCH-02, ARCH-04, ARCH-05 and ARCH-06 · Drafted by Opus 5.6

Astra 6.3 has not reviewed this. It builds on [ADR 0002](../adr/0002-local-time-is-the-record.md), which James accepted: a saved 09:00 stays 09:00.

## 1. What people get

James presses **Add event**, enters "Java lecture", Monday 4 January 2027, 09:00 to 11:00, category School, and saves. It appears once in Today on that day and once in that week in Calendar.

**Not in this wave:** editing, moving, deleting, undo and all-day events (wave 4), Day and Month views (wave 4), repeating events (wave 5), travel, reminders and checklists (wave 6).

**Consequence:** an event saved with a mistake cannot be corrected until wave 4.

## 2. Decisions James accepted

| # | Decision | Chosen | Alternative |
|---|---|---|---|
| 1 | Week on a phone | A list grouped by day. Seven columns on a phone would be about 50 pixels each | The same grid, scrolled sideways |
| 2 | Week on a computer | Our own grid | A calendar library. See section 7 |
| 3 | Where an event is added | Its own page, opened from Today or Calendar | A window on top of the calendar |
| 4 | Event in another time zone | Shown at this device's time, with its own time beside it: "11:00 (09:00 America/Vancouver)" | Only this device's time |
| 5 | Overlapping events | Allowed and shown side by side, with no warning | Warn when saving |

Decision 5 follows the accepted rule "permit manual overlaps". A warning could be added later.

## 3. What an event is

| Field | Rule |
|---|---|
| Title | Required. Trimmed, 1 to 255 characters |
| Start and end | Date and time to the minute, between the years 2000 and 2100. End is after start. It may be on a later day |
| Time zone | Starts as the account's zone. Can be changed on the form |
| Category | Optional, and must be the person's own |
| Counts toward workload | Copied from the category when the event is saved. Without a category, no. Changing the category's setting later does not change saved events |

The last row settles an open question from [Architecture](../ARCHITECTURE.md) section 8. The order is: what the person says, then the category, then the event type. The form does not show this field yet, because nothing uses it before scheduling exists.

Description, location and "blocks availability" arrive in wave 4 with editing.

### Java types

```java
record SourceTime(LocalDateTime local, ZoneId zone, ZoneOffset offset)   // ADR 0002
record TimedRange(Instant start, Instant end)                            // end after start
final class CalendarItem { id, title, type, start, duration, categoryId, countsTowardWorkload, version }
```

`CalendarItem` holds one `SourceTime` and a duration. All-day items and point reminders get their own types in wave 4, when their rules are designed. Until then the only item type is `EVENT`.

### Clock changes

| Typed time | Result |
|---|---|
| Skipped when clocks go forward, such as 02:30 in Toronto on 14 March 2027 | Refused, with a valid time suggested. The form offers it as a button |
| Happens twice when clocks go back | The earlier one. Choosing the later one is left to wave 4 |

## 4. Saving exactly once

If the connection drops after the server saves but before the answer arrives, pressing Save again must not create a second event.

1. Opening the form creates a random key. Every attempt from that form sends the same key.
2. The server records the key and the event in one transaction.
3. The same key with the same details returns the first event, without creating another.
4. The same key with different details is refused with 409 `ALREADY_SAVED`. The page says that an earlier version was saved, and links to its week in Calendar.

| Rule | Reason |
|---|---|
| A refused save, such as an empty title, releases the key | The person can correct it and try again |
| The key belongs to the account | Two people cannot collide |
| Details are compared by a SHA-256 digest | The titles are not stored a second time |
| Keys are kept for 24 hours. Old ones are deleted when that person next saves | No timer that would wake the sleeping database |
| If the event was deleted since, the answer is `ALREADY_SAVED` | Pressing Save again must not bring it back |
| A replay returns the event as it is now | It may have been edited since, once wave 4 exists |

Tested on PostgreSQL 18 with two requests at the same moment. The second waited for the first. When the first committed, the second found its record. When the first was undone, the second succeeded.

## 5. Endpoints

| Endpoint | Success | Failures |
|---|---|---|
| `POST /items`, with an `Idempotency-Key` header | 201, the item, `Location` and `ETag` | 400 if the key is missing, 409 `ALREADY_SAVED`, 422 |
| `GET /items/{id}` | 200, the item and `ETag` | 404 |
| `GET /occurrences?from=2027-01-04&to=2027-01-11&zone=America/Vancouver` | 200, a list in time order | 422 |

`to` is not included. A request covers at most 62 days, and more than 5,000 results is refused, not cut short.

**An occurrence** is one appearance of an event. Today they match one to one. In wave 5 a weekly event will have many, so Today and Calendar use occurrences from the start.

```json
{
  "itemId": "8c1e…", "occurrenceKey": "once",
  "title": "Java lecture", "categoryId": "5f0c…",
  "startAt": "2027-01-04T11:00:00-05:00", "endAt": "2027-01-04T13:00:00-05:00",
  "startLocal": "2027-01-04T09:00", "endLocal": "2027-01-04T11:00", "timezone": "America/Vancouver"
}
```

This is the answer for a device in Toronto. `startAt` is already written in the zone that was asked for, so the web app shows its clock reading and **never converts between zones**. A phone with outdated clock rules therefore still shows the right time. The current Chromium, WebKit, macOS and Java all have British Columbia's 2026 change, but older phones may not.

A skipped time returns `TIME_DOES_NOT_EXIST` on `startLocal` or `endLocal`, with a new optional `suggestion` in the field error.

## 6. Tables

| Table | Migration | Columns |
|---|---|---|
| `calendar_items` | `V007__items.sql` | `id`, `owner_id`, `type`, `title`, `start_local`, `timezone`, `start_offset_seconds`, `duration_minutes`, `category_id`, `counts_toward_workload`, `version`, `created_at` |
| `item_requests` | `V008__item_requests.sql` | `owner_id` and `key` as primary key, `digest`, `item_id`, `created_at` |

- **Another person's category cannot be attached**, even by a bug. The foreign key covers owner and category together. Tested: the database refuses it.
- **Deleting a category** keeps its events, removes the category from them and raises their versions, in one transaction. It locks the category first. Tested against an event being saved at the same moment: the event survived without the category.
- **Finding a week:** the index is on owner and local start. The query takes events that start before the last date plus two days, and whose start plus duration is after the first date minus two days. Java then filters exactly, as ADR 0002 decided. With 20,000 events for one person, the slowest plan took 1.5 ms on James's Mac. The free database will be slower, and OPS-01 measures it.

## 7. The week grid: ours or a library?

| | Our own (chosen) | FullCalendar 7 (MIT) |
|---|---|---|
| Wave 3 | A grid, and about 50 lines to place overlapping events | Less work |
| Wave 4: dragging and resizing | We write and test it. **This is the real cost** | Included |
| Time zones | Shows the server's clock readings directly | Has its own zone handling, which we must switch off |
| Keyboard and screen readers | Ordinary links and lists that we control | We depend on what it offers |
| Styling (CF-04) | Entirely ours | Must override its styles |
| New code to trust | None | The library and a date library it requires |

We build our own because the hard parts of this calendar, clock rules and recurrence, are already on the server. What remains is drawing boxes. If dragging proves too costly in wave 4, only the grid component would be replaced.

## 8. How the web app behaves

| Rule | Reason |
|---|---|
| Today and Calendar read through one `occurrences` module | One source, so they cannot disagree |
| After saving, every loaded date range is refetched | Simple and always right |
| Ranges refetch when the window regains focus | An event added on the phone appears on the computer. No form on these pages can be disturbed |
| Today changes to the new date after midnight, and when the page is reopened | It would otherwise show yesterday |
| The week is in the address: `/calendar?week=2027-01-04` | Back, reload and links work |
| An event past midnight appears on both days | It occupies both |
| Saving returns to the page it was opened from. Calendar opens on the event's week | The person sees the result |
| If a save fails, everything typed stays | |

The week starts on Monday, and Calendar opens on the current week.

## 9. Method contracts

`CreateItemService`, `CalendarItem`, `ItemRepository.insert` and `OccurrenceQuery.find` are described in [Architecture](../ARCHITECTURE.md) sections 4 and 5. This wave adds or fixes:

| Method | Contract |
|---|---|
| `RetryRecords.claim(OwnerId, IdempotencyKey, digest, now)` | Returns new, replay with the item id, or different content. One `INSERT … ON CONFLICT DO NOTHING`, so the database decides |
| `RetryRecords.complete(OwnerId, IdempotencyKey, UUID itemId)` | Same transaction as the insert |
| `ItemRepository.find(OwnerId, UUID)` | Empty means "not found for this owner" |
| `ItemRepository.findNear(OwnerId, LocalDate from, LocalDate to)` | Widened by two days on each side, and by each event's duration. May return too many, never too few |
| `DateWindow.of(LocalDate from, LocalDate to, ZoneId zone)` | In `calendar`'s root package, because `OccurrenceQuery` uses it. At least one day. Gives the exact start and end instants |
| `Occurrence` | A record in the root package. The service builds it, since the root may not use `domain` |
| `TimedRange.overlaps(Instant from, Instant to)` | Domain. A range that only touches the window is outside |
| `ScreenRange.requireDays(LocalDate from, LocalDate to)` | Domain. 1 to 62 days, for screens only. The feed will need more |

**Time zone names.** `calendar` now needs the same check that `preferences` has, and the two may not import each other. The check moves to `shared`, which is allowed once two modules need it.

## 10. Tickets

Two per developer: [CAL-01A](../tickets/CAL-01A.md), [CAL-02A](../tickets/CAL-02A.md), [CAL-01W](../tickets/CAL-01W.md) and [CAL-02W](../tickets/CAL-02W.md). The [contract](../../contracts/openapi.yaml) is merged first, so both can start together.

| Order | API developer | Web developer |
|---|---|---|
| 1 | CAL-01A: create and read an event, saving exactly once, category deletion | CAL-01W: the Add event page |
| 2 | CAL-02A: occurrences in a date range | CAL-02W: Today and Week |

## 11. Tests that decide whether this works

1. "Java lecture" appears once in Today and once in Week.
2. The same save sent twice, one after the other and at the same moment, creates one event.
3. A failure after the event is inserted leaves neither the event nor the key.
4. Another person's event and a missing one give the same 404. Another person's category is refused exactly like a missing one.
5. An event saved in Vancouver shows at 11:00 on a device in Toronto, with 09:00 beside it.
6. An event from 23:00 to 01:00 appears on both days. One ending at midnight does not appear on the next.
7. Skipped and repeated hours in Toronto behave as section 3 says.
8. An event survives a change of clock rules at 09:00. The test supplies its own rules.
9. Events near the edge of a week appear for zones at UTC+14 and UTC−12.
10. After logout, no event title is on screen or in the cache.

## 12. Accepted limits

- Someone who changes the details after a lost connection sees `ALREADY_SAVED`, and cannot correct the saved event until wave 4.
- On the two days a year when clocks change, the grid still draws 24 hours, so events in a repeated hour can look overlapped.
