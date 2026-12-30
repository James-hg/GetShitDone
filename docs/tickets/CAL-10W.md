# CAL-10W · Dragging

| | |
|---|---|
| Release | v0.1, wave 4 |
| Status | Ready |
| Lead | Opus 5.6 |
| Implementer | Web developer, Sonnet 5.6 |
| Depends on | CAL-07W. Uses the stub API |
| Paths | `apps/web/**` |

## Goal

With a mouse, a person drags an item to another time or day, or drags its lower edge to change when it ends.

Read first: [Wave 4 design](../design/wave-4-everyday-editing.md) sections 2, 3 and 7, "Dragging" above all.

## In scope

Moving and resizing in the hour grid of Day and Week, with Undo.

No new dependencies.

## Not in scope

Touch, all-day items, Month, dragging to add. The item's own page does everything dragging does, by keyboard and touch.

## Rules that are easy to miss

- **Never convert between zones.** Find how many days and minutes the box moved, and add both to `startLocal` and `endLocal`. For resizing, only to `endLocal`. Send them with the item's own `timezone` and the occurrence's `version`.
- **Steps of 15 minutes**, counted from the grid: something that starts at 09:10 can be dropped at 09:15 or 09:30.
- **Mouse and pen only.** A finger scrolls, as before. Only the main button starts a drag.
- **A small movement is still a click** and opens the item. After a real drag, no click follows. Items are links, so the browser's own link dragging must be off.
- **While dragging**, the box shows its new times, and Escape puts it back. So does losing the pointer.
- **The grid scrolls** near its upper and lower edges.
- **Nothing moves under the hand:** answers that arrive during a drag wait until it ends.
- **After dropping**, the box stays at its new place while saving, and nothing else can be dropped on the same item until the answer. Dropped where it was: no request.
- **If it is refused**, the box goes back, and a message says why. After a 412 it goes to the newest saved place. After `TIME_DOES_NOT_EXIST` the message names the suggested time.
- **No answer:** read again, and say that the change may not have been saved.
- **An item over midnight** can be moved by any of its parts. Only its last part has the lower edge. It is never shorter than 15 minutes, and it can be made to end on the next day only in Week.
- **A reminder** moves, but has no lower edge. Very short boxes can still be moved: the edge must not cover them.
- **The years 2000 to 2100** still hold, as the server says.

## Acceptance

| # | Given | When | Then |
|---|---|---|---|
| 1 | An event from 09:00 to 11:00 | It is dragged one hour down | One request, 10:00 to 12:00, with its version. "Java lecture was changed." with Undo, which puts it back |
| 2 | The same in Week | It is dragged to Thursday | The same times on Thursday |
| 3 | Its lower edge | It is dragged to 11:30, then above its start | It ends at 11:30, then 15 minutes after its start |
| 4 | A 09:00 Vancouver event on a device in Toronto, drawn at 11:00 | It is dragged one hour down | The request says one hour later on Vancouver's clock, and `America/Vancouver` |
| 5 | An event from 23:00 to 01:00 | Its second part is dragged one day later | Both parts move |
| 6 | A click, a 3 pixel movement, and Enter | | Each opens the item |
| 7 | A drag | Escape is pressed, or the pointer is lost | It is back, with no request and no click |
| 8 | An item changed elsewhere | It is dragged | 412. It shows at its newest saved place, and the message says it had changed |
| 9 | Toronto, a drop on the hour skipped on 14 March 2027 | | It goes back, and the message suggests a time |
| 10 | The answer is lost, once with the change saved and once without | | The grid shows what is saved |
| 11 | A window focus during a drag | The items are read again | The box stays in hand |
| 12 | A touch screen | A finger drags over an item | The grid scrolls, and nothing moves. A tap opens the item |
| 13 | A reminder and a 10 minute event | Each is dragged | Each moves |
| 14 | Chromium and WebKit | All rows | They pass in both |

## Commands and return

As in [ID-01W](ID-01W.md). Do not commit.
