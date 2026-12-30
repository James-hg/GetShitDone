# CAL-02W · Today and Week

| | |
|---|---|
| Release | v0.1, wave 3 |
| Status | Verified |
| Lead | Opus 5.6 |
| Implementer | Web developer, Sonnet 5.6 |
| Depends on | CAL-01W. Uses the stub API |
| Paths | `apps/web/**` |

## Goal

People see their events in Today and in the week.

Read first: [Wave 3 design](../design/wave-3-first-event.md) sections 2, 5, 7 and 8, and `/occurrences` in [`contracts/openapi.yaml`](../../contracts/openapi.yaml).

## In scope

1. One `features/occurrences` module that both pages read through. Today and Calendar still never import each other.
2. Today: the date, and its events in time order.
3. Calendar: one week from Monday, with previous, next and this week.
4. Wide windows show a grid of seven days by 24 hours. Narrow ones show a list grouped by day.

No new dependencies.

## Not in scope

Day and Month views, dragging, opening or editing an event, visual styling beyond what makes it readable.

## Rules that are easy to miss

- **Show the clock reading inside `startAt` as it is.** Never pass it to `Date` or `Intl` with a zone. Date arithmetic uses dates alone.
- **An event in another zone** shows both times, "11:00 (09:00 America/Vancouver)". Decide by whether `startAt`'s clock reading differs from `startLocal`, not by zone names, since browsers name some zones differently.
- **The device's zone and today's date** are read again when the page is shown again, and at midnight.
- **An event past midnight** appears on each day it touches, drawn only within that day, with its full times in words.
- **Overlapping events** sit side by side. Placing them is a pure function with its own tests.
- **A very short event** is still tall enough to read and select.
- **The grid opens scrolled to 08:00**, or to the earliest start on a day shown, if that is earlier. An event that began the day before does not count, so that one night shift does not hide every morning.
- **A category shows its name** as well as its color. Text on the color stays readable, whatever the color is.
- **Screen readers** get each day as a labelled list in time order, in both layouts.
- **These queries refetch on window focus**, unlike Settings. While one loads, the last known events stay.
- **`week` in the address** is moved to its Monday. Anything unreadable means this week.
- **After adding an event from Calendar**, Calendar opens on that event's week.
- **Nothing on screen or in the cache after logout**, as before.

## Acceptance

| # | Given | When | Then |
|---|---|---|---|
| 1 | "Java lecture" today | Today, then Calendar opens | It appears once on each, with its times and category |
| 2 | An event is added | Sam returns | It is there without a reload |
| 3 | A device in Toronto, and a Vancouver event | The week opens | Both times show, and it sits at 11:00 in the grid |
| 4 | 23:00 to 01:00 | The week opens | It is on both days |
| 5 | Three events, two of which overlap | The week opens | All are fully visible and selectable |
| 6 | Previous, next, this week, reload and Back | | The address, dates and events agree |
| 7 | A year boundary, and a week when clocks change in Toronto | The week opens | Seven correct dates |
| 8 | 375 pixels wide | Calendar opens | A list by day, with no sideways scrolling |
| 9 | No events | Either page opens | It says so |
| 10 | A failed read | Either page opens | An error with "Try again" |
| 11 | The page is open at midnight | The date changes | Today shows the new date and its events |
| 12 | An event was added on another device | The window regains focus | It appears |
| 13 | Events are on screen | Sam logs out, then presses Back | No title is on screen or in the cache |
| 14 | Keyboard only, and a screen reader's view | The week is explored | Every event can be reached, with its day, times and category |

## Commands and return

As in [ID-01W](ID-01W.md). Do not commit.
