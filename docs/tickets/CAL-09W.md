# CAL-09W · All-day items, blocks and reminders

| | |
|---|---|
| Release | v0.1, wave 4 |
| Status | Ready |
| Lead | Opus 5.6 |
| Implementer | Web developer, Sonnet 5.6 |
| Depends on | CAL-03W, and the merged contract. Uses the stub API |
| Paths | `apps/web/**` |

## Goal

A person can add and edit all four kinds of items, and tell them apart in Today and Calendar.

Read first: [Wave 4 design](../design/wave-4-everyday-editing.md) sections 2, 4 and 7, and `NewItem`, `ItemChange`, `Item` and `Occurrence` in [`contracts/openapi.yaml`](../../contracts/openapi.yaml).

## In scope

1. Both forms: a choice of kind, and "All day" for events and reminders.
2. All-day items and reminders in Today and Week.
3. The stub API follows the same rules.
4. **Remove the lead's stopgap.** `features/occurrences/occurrences.ts` and `features/events/events.ts` ignore items without times. It is marked there.

No new dependencies.

## Not in scope

Day and Month (CAL-07W), dragging (CAL-10W). The form does not show the workload or availability settings.

## Rules that are easy to miss

**The form**

- "Add event" becomes "Add". The page starts as an event, as today.
- Kind: Event, Work Block, Free Block, Reminder. A line under it says what the chosen one means. For a reminder: "Shows in your calendar. It does not notify you."
- **All day** hides the times and the zone. It asks for the first and the **last day**. The request sends the day after the last one. The two are never confused on screen.
- A reminder has one time, or one day.
- **Switching kind or All day keeps what was typed** where it still applies, and brings back the rest if the person switches back before saving. From times to all day, the last day is the day the event ends on, but not a day it only touches at midnight.
- Messages for a field that is no longer shown are cleared. `NOT_ALLOWED` on `type` shows beside the kind.
- On the event's page, only what differs is sent. If anything that says when differs, or All day does, send all the fields the kind needs. If only the kind differs, send only `type`, unless its times must change with it.
- The page after a 412 covers kind and all-day in words.

**Showing them**

- **All-day items come first** on each day, in both layouts and in Today. In the grid they sit in a row between the day's name and the hours, which stays in view while the hours scroll. Many on one day do not cover the hours.
- One over several days shows on each of them, saying "All day, Tue 5 Jan to Thu 7 Jan". One of a single day says "All day".
- **Never convert its dates.** They are the same on every device.
- **A reminder at a time** is drawn at that time as a short box that says one time, not a range.
- **The kind shows in words**, not only by color or style, except for events. Screen readers hear it too.
- The grid still opens at 08:00 or the earliest start. All-day items do not count.

## Acceptance

| # | Given | When | Then |
|---|---|---|---|
| 1 | Each kind, and each all-day form | It is added | The request matches the contract, and it shows correctly in Today and Week |
| 2 | All day from 5 to 6 January | It is saved, then opened | The request says `endDate` 7 January. The form says 6 January |
| 3 | That event | Devices in Kiritimati and in `Etc/GMT+12` | It is on the 5th and 6th on both |
| 4 | An event from 09:00 to 11:00 | All day is chosen, then taken back | The same times return. Saving then sends nothing |
| 5 | An event from 22:00 to 00:00 | All day is chosen | One day |
| 6 | A saved event | It becomes a Work Block, and that is undone | Only `type` is sent. It is an event again |
| 7 | A saved event | It becomes a reminder | One request with the kind and its time, and no end |
| 8 | Ten all-day items and three timed ones on one day | Week opens, wide and at 375 pixels | Everything can be reached, and the hours stay usable |
| 9 | A Vancouver reminder on a device in Toronto | | Both times, as for events |
| 10 | The kind and dates changed elsewhere | Save | The page after a 412 shows both in words |
| 11 | Server messages on `startDate`, `endDate` and `type` | Save | Beside the field, with focus |
| 12 | Keyboard only, and a screen reader's view | Rows 1 and 2 | They work. Each item is heard with its kind and whether it is all-day |
| 13 | A plain event | It is added and edited as before | Nothing else about it has changed |

## Commands and return

As in [ID-01W](ID-01W.md). Do not commit.
