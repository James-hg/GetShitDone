# CAL-07W · Day and Month

| | |
|---|---|
| Release | v0.1, wave 4 |
| Status | Ready |
| Lead | Opus 5.6 |
| Implementer | Web developer, Sonnet 5.6 |
| Depends on | CAL-09W. Uses the stub API |
| Paths | `apps/web/**` |

## Goal

Calendar shows a day, a week or a month, on a phone and on a computer.

Read first: [Wave 4 design](../design/wave-4-everyday-editing.md) sections 2 and 7.

## In scope

1. A choice of Day, Week and Month in Calendar. Previous, next and "today" work in each.
2. **Day:** the hour grid with one column, at every width.
3. **Month:** whole weeks from Monday, five or six rows as needed, or four.
4. Adding from a day, and returning to the view an item was opened from.

No new dependencies.

## Not in scope

Dragging (CAL-10W), a year view, remembering the last view.

## Rules that are easy to miss

- **The address says what is shown:** `?day=2027-01-04`, `?week=2027-01-04`, `?month=2027-01`, and nothing for this week. More than one, or an unreadable one, means this week. Links made in wave 3 still work.
- **Changing view keeps the place.** Today is kept if it is in view. Otherwise use the first day in view, and for a month the first of that month.
- **One grid.** Day and Week share it. Do not copy it.
- **Month on a wide window:** each day shows up to three titles, all-day ones first, then "2 more", which opens the day. Every day's number opens it too.
- **Month on a narrow window:** each day is one link with up to three dots in the categories' colors. It is read out as "Tuesday 5 January, 4 items". The dots are not the only sign: a day without items has none, and the count is in the link's name.
- **Days outside the month** are shown, are quieter, and work the same.
- **Today** is marked in every view, in more than color.
- **Items over several days or past midnight** are on each day they touch.
- **One request for a month**, for at most 42 days. An answer of `TOO_MANY_RESULTS` says so and suggests Week.
- **After changing or deleting** something, the person returns to the same view, on the item's new day if it left the one shown.
- "Add" from Day starts on that day.
- **Keyboard:** plain links, in date order. No arrow keys to learn.
- **Screen readers:** the month is a table with weekday headings, or a list by day. Say in the report which, and why.

## Acceptance

| # | Given | When | Then |
|---|---|---|---|
| 1 | Items of every kind on one day | Day, Week and Month open | Each shows them once |
| 2 | February 2027, January 2027, August 2027 | Month opens | 4, 5 and 6 rows, all dates correct |
| 3 | Five items on one day | Month opens wide | Three titles and "2 more", which opens the day |
| 4 | The same at 375 pixels | | Three dots, no sideways scrolling, and each day is large enough to tap (24 pixels or more each way) |
| 5 | Each view | Previous, next, today, reload, Back and Forward | The address, heading and items agree |
| 6 | Week of 4 January, today being 6 January, then the week after | Day is chosen | 6 January, then 11 January |
| 7 | An item opened from Month | It is moved to another month and saved | Month shows the new one, and Undo works there |
| 8 | An event from 23:00 to 01:00 on the last day of a month | Month and Day open | It is on both days |
| 9 | Old links with `?week=` and broken addresses | | They work, or show this week |
| 10 | The page is open at midnight | The date changes | Today's mark moves in every view |
| 11 | A failed read, and too many results | | A message with a way on |
| 12 | Keyboard only, and a screen reader's view | Month is explored | Every day and shown item is reached, with its date |
| 13 | Logout, then Back, from each view | | No title is left |

## Commands and return

As in [ID-01W](ID-01W.md). Do not commit.
