# PREF-01A · Account zone and categories

| | |
|---|---|
| Release | v0.1, wave 2 |
| Status | In progress |
| Lead | Opus 5.6 |
| Implementer | API developer, Sonnet 5.6 |
| Depends on | ID-03A |
| Paths | `apps/api/**` |

## Goal

Every account has a time zone and its own categories, starting with four.

Read first: [Wave 2 design](../design/wave-2-settings.md) sections 2 to 6, and [`contracts/openapi.yaml`](../../contracts/openapi.yaml).

## In scope

1. `timezone` when registering. Required, although the contract still lists it as optional.
2. `GET` and `PATCH /preferences`.
3. `GET`, `POST`, `PATCH` and `DELETE` for categories.
4. Two new calls in `RegisterAccountService`, for settings and categories.
5. `V005__preferences.sql` and `V006__categories.sql`.
6. Boundary rule 7, with a deliberately bad class like the other rules.

No new dependencies.

## Not in scope

Items and any link from an item to a category, undo, working week, sleep.

## Starting categories

| Name | Color | Counts toward workload |
|---|---|---|
| School | `#2563eb` | Yes |
| Work | `#b45309` | Yes |
| Personal | `#7c3aed` | No |
| Health | `#15803d` | No |

## Method contracts

As in the design, section 6.

## Rules that are easy to miss

- **`preferences` and `calendar` do not know about each other**, or about `identity`. The owner comes from `@CurrentOwner`.
- **Another person's category** gives exactly the response a missing one gives. Add `NOT_FOUND` to `Failure.Kind` if needed, and reuse the existing 404 body.
- **A name taken in the same moment** is caught by the unique index. Turn that one constraint into `ALREADY_USED`. Any other constraint error stays a 500.
- **Renaming a category to its own name**, or only changing its case, works.
- **Zone names:** compare with `ZoneId.getAvailableZoneIds()`, which is case-sensitive. `ZoneId.of` alone would accept `+02:00`. A missing, null or blank zone is `REQUIRED`, an unknown one `INVALID_FORMAT`.
- **Missing `countsTowardWorkload` when creating** is `REQUIRED`. Do not let it become `false`.
- **Several bad fields** are reported together, as in registration. The registration zone is the exception: `identity` reports its own fields first.
- **An id that is not a UUID** is 400 `MALFORMED_REQUEST`.

## Acceptance

| # | Given | When | Then |
|---|---|---|---|
| 1 | An invitation | Sam registers with `America/Vancouver` | `GET /preferences` returns it, and `GET /categories` returns the four above, by name |
| 2 | An invitation | The zone is missing, `+02:00`, `Mars/Base` or `america/vancouver` | 422 on `timezone`. No account, and the invitation still works |
| 3 | A failure while categories are created | Sam registers | No user, settings or categories, and the invitation still works |
| 4 | Sam and Ana are registered | Ana lists, changes and deletes using Sam's category id | Her list omits it. The other two return the same 404 as a random id, apart from `requestId`. Sam's category is unchanged |
| 5 | Sam has "School" | Sam adds `" school "` | 422 `ALREADY_USED` on `name`. Ana can add it to an account without one |
| 6 | Two requests at the same moment | Both add "Gym" | One 201 and one 422. One row exists |
| 7 | A category | Only its color is changed, to `#ABCDEF` | The rest stays, and the color returns as `#abcdef` |
| 8 | Bad values | Name empty or 51 characters, color `red` or `#abc`, workload missing | 422 naming every bad field |
| 9 | Saved settings and categories | The API restarts | They are unchanged |
| 10 | Nobody is logged in | Any of the new endpoints is called | 401 |
| 11 | A setup method is called outside a transaction | | It fails at once |

## Commands and return

As in [ID-01A](ID-01A.md). Do not commit.
