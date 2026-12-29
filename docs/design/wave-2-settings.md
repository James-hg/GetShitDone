# Wave 2 design: settings, categories and deployment

**Status:** James approved building this in advance on 29 December 2026, before reading it. Any decision here can still be changed · Covers ARCH-07, ARCH-12, and the wave 2 parts of ARCH-05 and ARCH-06 · Drafted by Opus 5.6

Astra 6.3 has not reviewed this.

## 1. What people get

- Registering saves the time zone of the device being used. The form shows it.
- A Settings page changes the time zone and manages categories.
- A new account starts with four categories.

| Decision for James | Chosen | Alternative |
|---|---|---|
| Starting categories | School, Work, Personal, Health | None, or other names |
| Which count toward workload | School and Work | |
| Zone when registering | Taken from the device and shown as text | One more field to fill in |
| Default settings | Only the time zone | Store settings before a feature uses them |

"Counts toward workload" does nothing visible yet. Items will copy it as their starting value in wave 3.

## 2. Account time zone

The account zone is the starting zone for new items. It does not change the zone of a saved item, and Calendar still displays times in the device's zone (P07).

**Which names are valid?** The server accepts exactly the region names Java knows (`ZoneId.getAvailableZoneIds()`). It refuses offsets such as `+02:00`, which carry no clock-change rules.

Checked on 29 December 2026: Java 25 knows all 418 names Chromium offers and all 449 WebKit offers. The two lists differ. Chromium says `Asia/Calcutta` and omits `UTC`. WebKit says `Asia/Kolkata`. So:

- The server stores the name it was sent.
- The Settings list always includes the saved zone, even when this browser's own list does not.

## 3. Categories

| Rule | Reason |
|---|---|
| Name: Unicode NFC, trimmed, 1 to 50 characters | Same treatment as display names |
| Names are unique within an account, ignoring case | Two "Work" categories cannot be told apart. It also makes a retried create harmless |
| Color: `#RRGGBB`, stored lowercase | The browser's own color picker needs that form |
| Listed by name, ignoring case | No ordering to maintain |
| Someone else's category and a missing one both return the same 404 | The answer must not reveal that it exists |
| Deleting asks for confirmation. No undo yet | Undo arrives with CAL-03 and will cover categories |
| Two edits at once: the last one wins | Unlike a calendar item, nothing is lost that cannot be seen and retyped |

Uniqueness is enforced by a database index. Checking first in Java would let two simultaneous requests both pass.

## 4. Endpoints

| Endpoint | Success | Failures |
|---|---|---|
| `POST /auth/register` | As before, now with `timezone` | `INVALID_FIELDS` on `timezone` |
| `GET /preferences` | 200, `{ "timezone": "America/Vancouver" }` | |
| `PATCH /preferences` | 200, saved settings | 422 |
| `GET /categories` | 200, list | |
| `POST /categories` | 201, category | 422, including `ALREADY_USED` on `name` |
| `PATCH /categories/{id}` | 200, category | 404, 422 |
| `DELETE /categories/{id}` | 204 | 404 |

In a PATCH, an omitted or null field is left alone, since nothing here can be empty.

**Contract order.** `timezone` is required by the API from PREF-01A. The contract lists it as optional until PREF-01W sends it, so that the web app keeps compiling in between. Nothing is deployed, so nobody meets the gap.

## 5. Tables

| Table | Migration | Columns |
|---|---|---|
| `user_preferences` | `V005__preferences.sql` | `owner_id` primary key and foreign key, `timezone` |
| `categories` | `V006__categories.sql` | `id` uuid primary key, `owner_id` foreign key, `name`, `color`, `counts_toward_workload`, `created_at`. Unique index on `(owner_id, lower(name))` |

Both foreign keys use `ON DELETE CASCADE`. Accounts made before these migrations have no settings. Only local test accounts exist, so reset the local database instead of writing a repair.

## 6. Method contracts

| Method | Contract |
|---|---|
| `AccountZone.of(String)` | `preferences.domain`. The only place a zone name is checked |
| `PreferencesSetup.createDefaults(OwnerId, String timezone)` | `preferences`' public interface. `Propagation.MANDATORY` |
| `PreferencesService.get(OwnerId)`, `changeZone(OwnerId, String)` | |
| `CategoryName.of(String)`, `CategoryColor.of(String)` | `calendar.domain` |
| `CategorySetup.createDefaults(OwnerId)` | `calendar`'s public interface. `Propagation.MANDATORY` |
| `CategoryService.list / create / change / delete` | Each takes `OwnerId` first |
| `CategoryRepository.find(OwnerId, UUID)` | Empty means "not found for this owner". There is no lookup by id alone |

`onboarding` calls both setup methods inside the registration transaction, in the order in [Architecture](../ARCHITECTURE.md) section 6. If either fails, no account exists and the invitation still works.

Boundary rule 7 arrives here: repository methods in `calendar` and `preferences` take `OwnerId` first.

## 7. How the web app handles server data (ARCH-07)

**Decision: add TanStack Query 5.** It keeps server data in memory, shares it between pages and refetches it after a change.

| | TanStack Query (chosen) | Our own hooks |
|---|---|---|
| Wave 2 | More than two small lists need | Enough |
| Wave 3 onward | Today and Calendar share cached date ranges, and an edit refetches every range it touches. This is built in | We would write and test it ourselves |
| Cost | One dependency (MIT) and its core package | More code of ours, where stale-data mistakes hide |

Adding it now lets us learn it on a list of categories, not on recurring events.

| Rule | Reason |
|---|---|
| The cache lives inside the signed-in frame and is emptied when the page is put away | Private data must not survive logout or come back with the Back button |
| Nothing is written to browser storage | Same reason |
| No automatic retries. A failed read shows "Try again" | A sleeping API answers slowly, it does not fail. Retries would hide real errors |
| After a change, refetch. Do not guess the result first | Simpler and always right. Moving events may need more in wave 4 |
| Query keys and calls live in the feature, such as `features/categories`. `fetch` stays in `src/api` | One place to change |
| `UNAUTHENTICATED` still leads to login through the existing listener | One path for ended sessions |

Forms keep using `src/features/forms`. A category always shows its name beside its color, so color is never the only clue. Visual styling is CF-04 and separate.

## 8. Deployment (ARCH-12)

Nothing in this section is built in wave 2 until James creates the accounts (OPS-01).

```text
main ──CI passes──► Vercel: web app at plan.<domain>
                └─► Render: API container ──► Neon: PostgreSQL
```

Hosting limits, read from each provider's documentation on 29 December 2026:

| Service | Free limit that matters |
|---|---|
| [Render](https://render.com/docs/free) | 0.1 CPU, 512 MB memory, 750 hours a month. Sleeps after 15 minutes and takes about a minute to wake. No shell |
| [Neon](https://neon.com/docs/introduction/plans) | 1 GB storage, 100 compute-hours and 5 GB of transfer a month. Restores reach back 6 hours |
| [Vercel Hobby](https://vercel.com/docs/plans/hobby) | 100 GB transfer. Does not say whether rollback is included |

| Decision | Reason |
|---|---|
| One environment, plus local development | Two hosted environments would share the same free hours |
| Deploy from `main` only after CI passes | [Render supports this directly](https://render.com/docs/deploys) |
| Migrations run when the API starts | The separate step before a deploy is for paid services |
| A migration must work with the previous version of the code. Remove a column one release after its last use | Rolling the code back does not roll the database back |
| Secrets live only in Render's and Vercel's settings, and in an ignored local file for the invite command | The repository is public |
| **Backups never go to GitHub Actions artifacts** | Downloading them needs only read access, and this repository is public |
| Backups are made with `pg_dump` to James's own computer | Six hours of history does not cover a mistake noticed the next day. OPS-02 sets the schedule and rehearses a restore |

**Most likely to fail:** Java within 512 MB and 0.1 CPU. OPS-01 measures memory and start time first, before any domain changes.

**James needs to:** create Render, Neon and Vercel accounts, choose the domain, and change its DNS.

## 9. Tests that decide whether this works

1. Two accounts cannot list, change or delete each other's categories. The answer for another person's category equals the answer for a missing one.
2. A failure while creating categories leaves no account, and the invitation still works.
3. Two simultaneous creates with the same name leave one category.
4. Settings and categories survive an API restart.
5. After logout, or on Back, no category name is on screen or in the cache.
