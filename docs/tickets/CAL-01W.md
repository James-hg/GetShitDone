# CAL-01W · Add event page

| | |
|---|---|
| Release | v0.1, wave 3 |
| Status | In progress |
| Lead | Opus 5.6 |
| Implementer | Web developer, Sonnet 5.6 |
| Depends on | PREF-01W, and the merged contract. Uses the stub API |
| Paths | `apps/web/**` |

## Goal

A person can add an event, and never adds it twice by accident.

Read first: [Wave 3 design](../design/wave-3-first-event.md) sections 1 to 4 and 8, and `/items` in [`contracts/openapi.yaml`](../../contracts/openapi.yaml).

## In scope

1. `/events/new`, opened by an "Add event" link on Today and on Calendar. It needs a login like they do.
2. Fields: title, start date and time, end date and time, time zone, category.
3. Saving with an `Idempotency-Key`.
4. After saving, return to the page it was opened from, which says "Java lecture was saved."

No new dependencies.

## Not in scope

Showing events (CAL-02W), editing, deleting, all-day, repeating. The form does not show the workload setting.

## How the form starts

| Field | Starts as |
|---|---|
| Date | Today on this device, or `?date=2027-01-04` in the address if that is a real date |
| Start | The next full hour. After 23:00 that is 00:00 tomorrow, but a date from the address is kept |
| End | One hour after the start. Changing the start moves the end with it and keeps the latest length. If the end is empty or not after the start, it stays |
| Time zone | The account's saved zone |
| Category | None |

## Rules that are easy to miss

- **One key per form.** Make it once with `crypto.randomUUID()` and send it with every attempt. A new form gets a new key.
- **After a lost connection, saving again** with the same details succeeds quietly.
- **`ALREADY_SAVED`** says "An earlier version of this event was already saved." and links to `/calendar?week=…` for the week of the first attempt that got no answer. Do not offer to save again with a new key.
- **Never convert between zones or work out offsets.** Send what the person chose. Do date arithmetic on dates and clock readings alone, not in the device's zone, so that a clock change cannot shift it.
- **`TIME_DOES_NOT_EXIST`** shows a button that fills in the suggested time.
- **Return only to Today or Calendar.** Carry the page as a fixed word, not as an address.
- **The title is private.** Do not put it in the address or in browser storage.
- **Zones and categories** come from the existing `preferences` and `categories` modules. The form appears once both have loaded, with "Try again" if either fails.
- **After saving, mark every `occurrences` query as out of date.** Nothing uses them yet.
- Use the browser's own date and time inputs.

## Acceptance

| # | Given | When | Then |
|---|---|---|---|
| 1 | Today, then Calendar | Sam adds "Java lecture" with a category | The request matches the contract. Sam is back on that page, with the message announced |
| 2 | The form | It opens | It starts as the table says, including near midnight, where the end is on the next day |
| 3 | A 2 hour event | The start moves to another day and time | The end keeps it at 2 hours |
| 4 | An empty title, end before start, a category that was deleted | Sam saves | The server's message is beside the field, focus is on the first one, and what was typed stays |
| 5 | A skipped time | Sam presses the suggested time | It is filled in, and saving works |
| 6 | The answer is lost after the server saved | Sam presses Save again | Both requests hold the same key and details. One event exists |
| 7 | The same, but Sam changes the title first | Sam saves | The "already saved" message and link appear |
| 8 | Save is pressed twice quickly | | One request |
| 9 | The session ended | Sam saves | Login opens, and leads back to an empty form |
| 10 | Zones or categories cannot be read | The form opens | An error with "Try again" |
| 11 | A device in Toronto, with an account in Vancouver | Sam saves 09:00 | The request says 09:00 and `America/Vancouver` |
| 12 | Keyboard only | Row 1 is repeated | It works |
| 13 | Sam added an event, then logged out | Sam presses Back | No title is on screen |

## Commands and return

As in [ID-01W](ID-01W.md). Do not commit.
