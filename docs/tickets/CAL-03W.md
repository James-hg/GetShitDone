# CAL-03W · Open, change, delete and undo

| | |
|---|---|
| Release | v0.1, wave 4 |
| Status | Verified |
| Lead | Opus 5.6 |
| Implementer | Web developer, Sonnet 5.6 |
| Depends on | CAL-02W, and the merged contract. Uses the stub API |
| Paths | `apps/web/**` |

## Goal

A person opens an event, corrects it or deletes it, and can undo. A change made elsewhere is never overwritten unseen.

Read first: [Wave 4 design](../design/wave-4-everyday-editing.md) sections 2, 3 and 7, and `/items/{id}`, `/undo` and `DELETE /categories/{id}` in [`contracts/openapi.yaml`](../../contracts/openapi.yaml).

## In scope

1. Events in Today and Calendar are links to `/events/{id}`.
2. That page is the event's form, ready to edit, with Save and Delete. It shares its fields with Add event.
3. Description and location, on both forms. Location shows on the event in Today and Calendar.
4. An Undo message after a change, a deletion, and a category deletion in Settings.
5. The page after a 412, and after an event was deleted elsewhere.
6. The stub API gains the new endpoints, with the real rules for versions and undo.

No new dependencies.

## Not in scope

All-day, other types, Day and Month, dragging. The form does not show the workload or availability settings.

## Rules that are easy to miss

**Opening and saving**

- **Read the event when the page opens**, and never again behind the person's back while they edit.
- **Send only the fields that differ from what was opened**, with `If-Match` made from `version` in the body, not from the `ETag` header. The three time fields go together, and only if one of them changed.
- **If nothing differs**, Save sends nothing and returns, without a message.
- **After saving or deleting**, return to the page and week the event was opened from. Calendar opens on the event's new week if it moved. Carry fixed words and a date in the address, never an address.
- **No answer:** the text stays, and Save sends the same again.
- **An event's zone** may be missing from the browser's list. It must still be offered and kept.
- **Private text** never goes in the address or in browser storage.

**Changed elsewhere (412)**

- Read the event again. Say "This event has changed since you opened it."
- List each field the person changed whose saved value is now different, with both values in words. Also show what else changed.
- **Save my changes** sends only the person's fields, from the new version. **Use the saved version** fills the form with it.
- If reading shows that the saved event already equals what the person wanted, treat it as saved.
- A second 412 repeats this with the newest version.
- **Deleting after a 412** shows the current event first, then asks to delete again.
- **404** says that the event was deleted. What was typed stays readable. For Delete, a 404 counts as deleted.

**The Undo message**

- It lives in the signed-in frame, so it stays while moving between pages, and it is removed on logout and whenever private content leaves the screen.
- It names what happened: "Java lecture was changed.", "Java lecture was deleted.", "School was deleted."
- Only the latest is offered. It disappears after `seconds`, but not while it holds focus or the pointer is over it.
- It is announced once, and its button is reached by keyboard. When it disappears, focus is not lost.
- After undoing it says "Undone." A 409 says that it can no longer be undone. With no answer, it offers to try again.
- After undoing, everything that shows events or categories is read again.

**Links in the grid**

- A box stays readable and selectable as today, including short and side by side ones. Now that a click opens the event, remove the second click that puts a widened box back, if nothing needs it.
- A screen reader hears one link with the title, day, times, category and location.

## Acceptance

| # | Given | When | Then |
|---|---|---|---|
| 1 | "Java lecture" in Today, then in Calendar | It is selected by mouse, by Enter and by touch | Its page opens with every field filled in |
| 2 | That page | 09:00 becomes 10:00 and is saved | One request with the three time fields and `If-Match`. Sam is back where they were, the event shows 10:00, and Undo is offered |
| 3 | That message | Undo | The event shows 09:00 again without a reload |
| 4 | Only the title changed | Save | Only the title is sent |
| 5 | Nothing changed | Save | No request |
| 6 | The event moves to another week from Calendar | Save | Calendar shows the new week |
| 7 | An event | Delete | It goes at once, without a question, and Undo brings it back |
| 8 | A second tab with the old version, changing the title | Save | The page after a 412 shows both titles. Each of the two choices works |
| 9 | The time was changed elsewhere, the title here | Save, then Save my changes | Both changes remain |
| 10 | The event was deleted elsewhere | Save | The page says so, and the typed text is still there |
| 11 | The answer to a save, and to a deletion, is lost | It is sent again | It succeeds, with one change made |
| 12 | A skipped time, an empty title, a category that has gone | Save | As in Add event: messages beside the fields, focus on the first |
| 13 | "School" with events | It is deleted in Settings, then undone | It is back, and so is its color on the events |
| 14 | An Undo message | 30 seconds pass, once untouched and once with focus on it | It goes. It stays until focus leaves |
| 15 | An Undo message | Sam logs out, then presses Back | No title on screen or in the cache |
| 16 | An event read that fails, an unknown id, and an id that is not a UUID | The page opens | "Try again" for the first, and "not found" with a way back for the others |
| 17 | A long description with line breaks and `<b>` | It is saved and opened | It shows exactly as typed |
| 18 | Keyboard only, and 375 pixels wide | Rows 2, 3, 7 and 8 | They work |

## Commands and return

As in [ID-01W](ID-01W.md). Do not commit.
