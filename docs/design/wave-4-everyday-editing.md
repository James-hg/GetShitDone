# Wave 4 design: everyday editing

**Status:** accepted by James · 30 December 2026 · Covers the wave 4 parts of ARCH-02, ARCH-05 and ARCH-06 · Drafted by Opus 5.6

Astra 6.3 has not reviewed this. It builds on [wave 3](wave-3-first-event.md) and [ADR 0002](../adr/0002-local-time-is-the-record.md).

## 1. What people get

James opens "Java lecture", changes 09:00 to 10:00 and saves. A message says it was changed and offers **Undo** for 30 seconds. An old tab that still shows 09:00 cannot overwrite the change without James seeing it first.

The wave is about twice the size of wave 3, so it has two halves. Each is checked with both apps running.

| Half | Adds |
|---|---|
| 1 | Open, change, move and delete an event. Undo. Warnings about changes made elsewhere. Description and location |
| 2 | All-day events, Work Blocks, Free Blocks and reminders. Day and Month views. Dragging. The recurrence calculation, which nothing shows until wave 5 |

**Not in this wave:** repeating events (wave 5), travel, notifications and checklists (wave 6), adding an event by clicking an empty hour.

## 2. Decisions James accepted

| # | Decision | Chosen | Alternative |
|---|---|---|---|
| 1 | Selecting an event | Opens its own page, ready to edit | A read-only page with an Edit button. One more step each time |
| 2 | Deleting an event | At once, with Undo for 30 seconds | Ask "Are you sure?" first |
| 3 | An event that changed elsewhere while you edited it | Show what differs, then you choose | Merge silently when the two changes touch different fields |
| 4 | What a reminder is | Something at a time or on a day, such as "Pay rent". It appears in the calendar. It does not notify you and cannot be ticked off | Leave reminders out until wave 6 |
| 5 | An all-day event over several days | Shown on each of its days | One long bar. Looks better, but is harder to build and to read aloud |
| 6 | Dragging | With a mouse, in steps of 15 minutes, in Day and Week. On a touch screen you change the times on the event's page | Dragging by touch too, which competes with scrolling |
| 7 | Month on a phone | Up to three dots on each day. Tapping a day opens it | A list of the whole month |
| 8 | "Counts toward workload" and "Blocks availability" | Saved with sensible values, but not on the form until scheduling uses them | Show both now |

Undo within 30 seconds, and refusing old edits, were accepted in the original baseline.

## 3. Changing something exactly once, and safely

### Old edits are refused

Every event has a version that rises with each change. A change must say which version it was made from.

| Situation | Answer |
|---|---|
| The version is current | Saved |
| The version is old | 412 `CHANGED_SINCE`. Nothing is saved |
| No version was sent | 428 `VERSION_REQUIRED` |
| The change leaves nothing different | Success, even with an old version. The version does not rise |

The last row handles a lost answer. If a save succeeded but the connection dropped, pressing Save again finds the change already made and reports success. The HTTP standard allows this ([RFC 9110, section 13.1.1](https://www.rfc-editor.org/rfc/rfc9110#section-13.1.1)).

**What the person sees after a 412.** Everything typed stays. The page says "This event has changed since you opened it" and lists each field that differs, with the saved value beside theirs. They choose **Save my changes** or **Use the saved version**. Only fields they changed are sent, so a new title does not undo someone else's new time.

- If the event was deleted, the page says so and keeps the typed text on screen.
- A dragged event goes back to its saved place, and the message says why.

### Undo

Each change or deletion keeps the rows as they were before, for the Undo button to put back.

| Rule | Reason |
|---|---|
| Undo is offered for 30 seconds. The server allows 40 | A press at the last second still has to travel |
| It works only if the event has not changed again since | Undoing must not erase a newer change |
| Sending the same undo twice succeeds, and changes nothing the second time | The answer may be lost |
| An undone event gets a new, higher version | An old tab can never match by accident |
| If its category was deleted meanwhile, the event returns without one | Losing the event would be worse |
| If a deletion's answer is lost, deleting again returns the same Undo | That is when it is needed most |
| An unknown, expired or outdated undo, or another person's, gives one answer, 409 `UNDO_UNAVAILABLE` | It reveals nothing |

**It covers** changing, moving and deleting an event, and deleting a category, as wave 2 promised. Undoing a category deletion puts it back on its events. If any of those events changed meanwhile, or the name was taken, it is refused as a whole. Deleting a category still asks first, since it touches many events.

**It does not cover** adding an event (delete it instead), renaming a category, or an undo itself.

**Why the server and not the browser?** The browser could send the old values back, but it could not bring back a deleted event under the same identity. One mechanism covers both, and wave 5 needs it when a series is split into two.

**Privacy:** the kept rows hold titles and descriptions. They are deleted when that person next changes something, so a deleted event's text can stay in the database longer than 40 seconds. A timer would delete it on time, but would wake the sleeping database.

## 4. Kinds of items

| | Event | Work Block | Free Block | Reminder |
|---|---|---|---|---|
| When | Start and end, or all day | Start and end | Start and end | One time, or one day |
| Blocks availability | Yes. All-day: no | Always | Always | Never |
| Counts toward workload | Category, otherwise no | Category, otherwise yes | Never | Never |

- An item can change from one kind to another if its times fit the new kind.
- Changing the category, or the kind, takes the workload setting afresh unless the request states it.
- **An all-day item is dates and nothing else.** 5 January is 5 January in every time zone. The form asks for the last day. The API uses the day after it, as everywhere else.

New optional text: a description of up to 5,000 characters with line breaks, and a location of up to 255. Both are shown as plain text. Location also appears in Today and Calendar.

```java
sealed interface Timing {
  record Timed(SourceTime start, Duration length)      // more than zero
  record Point(SourceTime at)                          // reminders
  record AllDay(LocalDate start, LocalDate end)        // end not included
}
```

A sealed type makes the compiler reject code that forgets one of the three.

## 5. Endpoints

| Endpoint | Success | Failures |
|---|---|---|
| `PATCH /items/{id}` with `If-Match` | 200, `{ item, undo }` | 404, 412, 422, 428 |
| `DELETE /items/{id}` with `If-Match` | 200, `{ undo }` | 404, 412, 428 |
| `DELETE /categories/{id}` | 200, `{ undo }`. Was 204 | 404 |
| `POST /undo` with `{ token }` | 204 | 409 `UNDO_UNAVAILABLE` |

- **An omitted field stays as it is. A null clears it.**
- **The fields that say when go together.** Sending one requires all that the kind needs. An unchanged time is not recalculated, so editing a title never moves an event.
- **Items and occurrences gain `version`** in their bodies, and the web app sends that. Some hosts rewrite the `ETag` header when they compress an answer, and every edit would then be refused.
- **Occurrences gain** `allDay`, `startDate`, `endDate` and `location`. An all-day one has no times, and a reminder has no end.

## 6. Tables

| Migration | Change |
|---|---|
| `V009__editing.sql` | `calendar_items` gains `description`, `location` and `blocks_availability`. New `undo_records`: `id`, `owner_id`, `item_id`, `before` and `after` (JSON), `undone`, `created_at` |
| `V010__kinds.sql` | `calendar_items` gains `all_day`. The zone may be empty for all-day items, and the duration zero for reminders. Checks refuse any other mix |

- **`before` holds whole rows**, written and read back by PostgreSQL itself. `after` holds the version each row must still have.
- **An all-day item is stored as midnight plus whole days**, without a zone. The search for a week then needs no second query or index.
- **Undo takes the category's lock first, then the event's.** The other order deadlocks when that category is being deleted.

### What I tried first

| Question | Result |
|---|---|
| Does a row survive the trip through JSON exactly? | Yes: accents, emoji, line breaks and microseconds, with the database set to another zone |
| Two saves from version 3 at once? | The second waits, then sees version 4 |
| Undo while its category is deleted? | Event first: PostgreSQL reported a deadlock. Category first: it worked |
| Undo pressed twice at once? | The second sees that it is done |
| Can Java's `Optional` tell "omitted" from "null"? | **No.** A title edit would have cleared the category. A small class with setters can |
| Can a link be dragged without opening? | Yes, in Chromium and WebKit. Clicking, Enter and tapping still open it |
| How slow is a month with 40,000 events? | 5 ms on James's Mac, reading the whole table. OPS-01 measures the free database |

## 7. How the web app behaves

| Rule | Reason |
|---|---|
| The Undo message lives in the signed-in frame | It stays while the person moves between Today and Calendar |
| Only the latest change is offered | One clear button |
| Logging out removes it | It holds a title |
| It is announced, and reached by keyboard. It does not vanish while focused | Thirty seconds is short |
| `/calendar?day=2027-01-04`, `?week=2027-01-04` or `?month=2027-01`. Alone, this week | Back, reload and links work |
| All-day items come first on each day, above the hours | They have no hour |
| Day uses the hour grid at every width | One column fits a phone, which gains a timeline |
| Month starts on Monday. Wide cells show up to three titles, then "2 more", which opens the day | |

**Dragging.** The box moves in the grid, and the web app adds the same number of days and minutes to the event's own clock reading. A 09:00 Vancouver lecture seen at 11:00 in Toronto and dragged one hour later becomes 10:00 in Vancouver. The browser still never converts between zones. Dragging the lower edge changes the end. Escape cancels. If the clocks skip the new time, the event goes back and the message suggests the next valid one.

The event's page does everything dragging does, by keyboard and touch.

## 8. The recurrence calculation

A pure function: a rule and a range of dates go in, dates come out. It knows nothing about items, zones or the database, so it can be built and tested alone. Wave 5 connects it.

```java
record RecurrenceRule(LocalDate first, Frequency every, int interval, Set<DayOfWeek> weekdays, Integer monthDay, LocalDate until, Integer count)
List<LocalDate> datesIn(LocalDate from, LocalDate to)
```

| Rule | Example |
|---|---|
| Daily, weekly on chosen days, or monthly on a day, every *n* | Every 2 weeks on Monday and Wednesday |
| Ends never, on a date that is included, or after a count. Never both | 4 times |
| Months without the day are skipped, and do not use up the count | The 31st, 4 times from January: Jan, Mar, May, Jul |
| "Every 2 weeks" counts weeks from Monday | |
| The first date must fit the rule | A Tuesday start for a Monday rule is refused |
| A distant range is reached directly, not by walking from the first date | A daily rule from 2000 answers for 2099 at once |

Cancelled and moved dates are not its concern. They still use up the count, as in the accepted example.

## 9. Method contracts

| Method | Contract |
|---|---|
| `ChangeItemService.change(OwnerId, UUID, long version, ItemChange)` | One transaction: lock, compare version, apply, save, keep the undo. Returns the item and its undo, if any |
| `ChangeItemService.delete(OwnerId, UUID, long version)` | The same, without an item |
| `UndoService.undo(OwnerId, UUID token)` | All rows go back, or none |
| `CalendarItem.changed(ItemChange, Category)` | Domain. Returns a new item, checked by the same rules as a new one |
| `ItemChange` | Domain. Says for each field whether it was sent |
| `ItemRepository.lock(OwnerId, UUID)` | Reads the current row and holds it until the transaction ends |
| `ItemRepository.update(OwnerId, CalendarItem)`, `delete(OwnerId, UUID)` | Only after `lock` |
| `UndoRecords.keep`, `claim`, `forget` | Every one takes `OwnerId` first |

`Failure` gains a kind for an old version, so that only `shared.web` knows the number 412.

## 10. Tickets

| Order | API developer | Web developer |
|---|---|---|
| Half 1 | CAL-03A: change, delete, undo, description, location | CAL-03W: the event's page, undo, changes made elsewhere |
| Half 2 | CAL-09A: all-day, Work Blocks, Free Blocks, reminders | CAL-09W: the same in the interface |
| | CAL-08A: the recurrence calculation | CAL-07W: Day and Month |
| | | CAL-10W: dragging |

CAL-09 and CAL-10 are new. CAL-03 was too large for one review, and dragging is easiest to test once Day exists. If time runs short, CAL-10W can move later without blocking anything.

The contract for each half is merged before its tickets start.

## 11. Tests that decide whether this works

1. Move an event, undo it, then see an old edit from a second tab refused. This is the wave's check.
2. Two saves from the same version at the same moment: one succeeds, one gets 412.
3. A save and a deletion whose answers are lost are sent again. Each happens once, and the deletion can still be undone.
4. After any undo, every column except the version equals what it was. The test reads the column list from the database, so a new column cannot be forgotten.
5. A failure while the undo is being kept leaves the event unchanged.
6. Editing only the title keeps the category, times and length, including across a clock change.
7. Another person's event, version and undo reveal nothing.
8. Deleting a category while an event is edited, or while an undo runs, never deadlocks or loses an event.
9. An all-day event stays on its date in Kiritimati, Vancouver and at UTC−12.
10. A drag in Toronto moves a Vancouver event by the same amount on its own clock.
11. After logout, no title remains, including in the Undo message.
12. The recurrence calculation agrees with a slow, obvious version of itself over thousands of random rules.

## 12. Accepted limits

- In an hour that happens twice, only the earlier time can be chosen. Wave 3 left this open. It is left out of v0.1: it matters for one hour a year, and never in Vancouver.
- Dragging an event from another zone across a clock change can land it an hour from where it was dropped. The message shows the new time, and Undo is there.
- If a person changes their text after a lost answer, they see "changed since you opened it", although the change was their own.
- After 30 seconds a deletion is final.
