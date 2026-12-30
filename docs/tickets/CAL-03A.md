# CAL-03A · Change, delete and undo

| | |
|---|---|
| Release | v0.1, wave 4 |
| Status | Verified |
| Lead | Opus 5.6 |
| Implementer | API developer, Sonnet 5.6 |
| Depends on | CAL-02A |
| Paths | `apps/api/**` |

## Goal

A person can change, move and delete an event, and undo it. An edit made from an old version is refused.

Read first: [Wave 4 design](../design/wave-4-everyday-editing.md) sections 3, 5, 6 and 9, and `/items/{id}`, `/undo` and `DELETE /categories/{id}` in [`contracts/openapi.yaml`](../../contracts/openapi.yaml).

## In scope

1. `PATCH` and `DELETE /items/{id}`, and `POST /undo`.
2. Undo for `DELETE /categories/{id}`, which now answers 200 with an undo.
3. `description`, `location` and `blocksAvailability` when creating, changing and reading. `version` and `location` in occurrences.
4. `V009__editing.sql`, as in design section 6. Existing events block availability.

No new dependencies.

## Not in scope

All-day items, other types, changing `type` (CAL-09A). Undo for adding an event or renaming a category.

## Rules that are easy to miss

**Changing**

- **Do not use `Optional` fields for the request body.** Jackson reads an omitted field and a null as the same empty value, so editing a title would clear the category. A class with setters works: a setter runs only for a field that was sent. Test it through HTTP.
- **Lock the item, then compare versions.** The state kept for undo must be the state that was replaced. Do not read the item through Hibernate before locking it, or the second read returns the first copy.
- **"Nothing different" is decided after trimming and filling in**, by comparing the changed item with the saved one. It succeeds with any version, raises nothing, and keeps no undo.
- **A repeat after a lost answer.** When nothing differs, the version sent is exactly one below the current one, and an undo of that change is still available, return that undo.
- **Invalid fields and an old version together:** the answer is 412. The person has to look at the event again anyway.
- **Equal times stay untouched.** If all three time fields equal what is saved, keep the start's offset and the duration. Then an event that ends in a repeated hour does not change length when its title is edited.
- **The category.** Omitting `countsTowardWorkload` while the category really changes takes the new category's setting. Sending the category it already has changes nothing.
- **The digest for saving once** must cover the new fields too. Requests without them must keep the digest they have today, so that a key claimed before an upgrade still replays.

**Undo**

- **`before` holds whole rows**, written with `to_jsonb` and read with `jsonb_populate_record`. Both were tested on PostgreSQL 18.
- **`after` holds each item's id with the version it must still have**, or that it must be missing.
- **Update a row that still exists. Do not delete and insert it again.** Later waves add rows that belong to an item and would vanish.
- **The new version** is one above the version after the change, or one above the deleted version.
- **Order of locks:** the undo record, then the category, then items by id. Locking an item before its category deadlocks against deleting that category. This was reproduced.
- **A category that has gone:** the item comes back without one.
- **Undoing a category deletion** is refused as a whole if any of its events has changed since, or if the name was taken.
- **Repeated undo** succeeds while the record exists, and does nothing.
- **Times:** `seconds` is 30, and the server allows 40, by the injected `Clock`. Records past that are deleted when that owner next changes, deletes or undoes something.
- **Undo reveals nothing.** Unknown, too old, changed since and somebody else's give the same 409.
- **Saving once still holds:** repeating the original `POST /items` after a deletion is `ALREADY_SAVED`, and after an undo it returns the event.

**Everywhere**

- `Failure` gets new kinds. Only `shared.web` knows the numbers 412 and 428.
- `If-Match` accepts one strong tag holding a whole number, and nothing else.
- Titles, descriptions and locations never appear in logs.

## Acceptance

| # | Given | When | Then |
|---|---|---|---|
| 1 | "Java lecture" at version 0 | It moves to 10:00 to 12:00 with `If-Match: "0"` | 200, version 1, the new times, and an undo of 30 seconds. `/occurrences` agrees |
| 2 | That undo | It is used | 204. Version 2, and every other column is as before row 1 |
| 3 | The event at version 2 | A change arrives from version 1 | 412 `CHANGED_SINCE`. Nothing changes |
| 4 | Two different changes from one version at the same moment | | One 200, one 412 |
| 5 | A change that was saved | The same request is sent again | 200 with the same version and the same undo |
| 6 | A category, description and location | Only the title is sent | The rest is unchanged |
| 7 | The same | Each is sent as null | It is cleared. A null title is 422 `REQUIRED` |
| 8 | An event in "School", which counts | The category becomes one that does not count, then the same one is sent again | Workload follows the first, and the second changes nothing |
| 9 | Only `startLocal` is sent | | 422 `REQUIRED` on `endLocal` and `timezone` |
| 10 | Toronto, 7 November 2027, an event from 00:30 whose stored length ends it in the second 01:30 | Its title is edited, sending the same times | Its length is unchanged |
| 11 | An event | It is deleted, the same request is repeated, then undone | The same undo twice, then the event is back with a higher version |
| 12 | A deleted event | 41 seconds pass | Undo is 409, and `DELETE` is 404 |
| 13 | An event changed twice | The first undo is used | 409. The second change stays |
| 14 | An undo | It is sent twice, one after the other and at the same moment | 204 each time. The version rises once |
| 15 | "School" with three events | It is deleted, then undone | All three are in it again, with higher versions |
| 16 | The same, but one event was edited, or another "School" was added | Undo | 409, and nothing changes |
| 17 | An event deleted from "School", and "School" then deleted | The event is undone | It is back, without a category |
| 18 | A category deletion runs while an event in it is edited, deleted or undone | Many rounds | No 500, no deadlock, no lost event |
| 19 | A failure while the undo is kept | A change, then a deletion | 500, and the event is untouched |
| 20 | Sam's event and undo | Ana changes, deletes and undoes them | 404, 404 and 409, as for missing ones |
| 21 | No `If-Match`, then `*`, `W/"1"`, `"1", "2"` and `"x"` | A change | 428, then 400 each |
| 22 | A description of 5,000 characters with emoji and line breaks, one of 5,001, and a location with a line break | Each is saved | Accepted, `TOO_LONG`, `INVALID_FORMAT` |
| 23 | Every column of `calendar_items`, listed from the database | An event with all of them set is changed, then undone | Only `version` differs. A column added later is covered without editing the test |
| 24 | Deleting an account | | Its undo records go too |

## Commands and return

As in [ID-01A](ID-01A.md). Do not commit.
