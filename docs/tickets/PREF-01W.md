# PREF-01W · Settings page

| | |
|---|---|
| Release | v0.1, wave 2 |
| Status | In progress |
| Lead | Opus 5.6 |
| Implementer | Web developer, Sonnet 5.6 |
| Depends on | ID-03W, and the merged contract. Uses the stub API, so it does not wait for PREF-01A |
| Paths | `apps/web/**` |

## Goal

People can change their time zone and manage their categories, and registering saves the device's zone.

Read first: [Wave 2 design](../design/wave-2-settings.md) sections 2, 3 and 7, and [`contracts/openapi.yaml`](../../contracts/openapi.yaml).

## In scope

1. `/settings`, a third link beside Today and Calendar. It needs a login like they do.
2. Time zone: a list of the browser's zones, saved with a button.
3. Categories: list, add, edit and delete.
4. Registering sends the device's zone, and shows "Time zone: America/Vancouver. You can change it later in Settings."
5. TanStack Query, set up as the design says.
6. While the session check is slow, show the same "starting up" message the forms use, after 5 seconds.

**New dependency allowed:** `@tanstack/react-query`, exact version 5.109.0. No devtools package.

## Not in scope

Visual styling, using categories in Calendar, undo, drag to reorder.

## Rules that are easy to miss

- **The saved zone is always in the list**, even if this browser does not offer it. See the design for why.
- **The cache lives inside the signed-in frame.** Empty it on `pagehide`, and before the frame shows anything again after a restore. Never write it to browser storage.
- **No automatic retries.** A failed read shows an error with "Try again". A failed save keeps what was typed.
- **After a change, refetch.** Do not show a result before the server confirms it.
- **Field errors** come from the server, `ALREADY_USED` included, and appear beside their field as in the register form.
- **A category's name is always shown** beside its color.
- **Deleting asks first**, naming the category. A 404 when deleting means it is already gone, so refetch and carry on. A 404 when editing says that it no longer exists.
- **Focus** never disappears: after adding, editing, deleting or cancelling, it goes somewhere sensible. State where in the report.
- Use the browser's own `<select>` and `<input type="color">`.

## Acceptance

| # | Given | When | Then |
|---|---|---|---|
| 1 | A device in America/Vancouver | Sam registers | The request holds that zone, and the page showed it |
| 2 | A saved zone | Sam opens Settings, picks another, saves and reloads | The new zone is selected |
| 3 | The saved zone is `Asia/Kolkata`, in both browsers | Settings opens | It is selected, and saving without a change does not alter it |
| 4 | Four categories | Settings opens | All appear by name, with color and workload setting |
| 5 | The list | Sam adds "Gym", edits it, then deletes it and confirms | Each change appears without a reload |
| 6 | "School" exists | Sam adds "school" | The message appears beside the name, and what was typed stays |
| 7 | The API cannot be reached | Settings opens, or a save is sent | An error with a way to try again. Nothing typed is lost |
| 8 | Settings is open | Sam logs out, then presses Back | No category name appears, and the cache is empty |
| 9 | The session ended | Sam saves | Login opens, and leads back to Settings |
| 10 | Keyboard only | Rows 2 and 5 are repeated | Everything works, and focus is always visible |
| 11 | The save button is pressed twice quickly | | One request is sent |
| 12 | The session check takes over 5 seconds | A signed-in page opens | It says the server is starting up |

## Commands and return

As in [ID-01W](ID-01W.md). Do not commit.
