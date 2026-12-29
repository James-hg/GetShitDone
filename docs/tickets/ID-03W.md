# ID-03W · Login screen and navigation

| | |
|---|---|
| Release | v0.1, wave 1 |
| Status | In progress |
| Lead | Opus 5.6 |
| Implementer | Web developer, Sonnet 5.6 |
| Depends on | ID-01W |
| Paths | `apps/web/**` |

## Goal

A person can log in and out. Signed-out visitors reach the login screen and return to where they were going.

Read first: [`contracts/openapi.yaml`](../../contracts/openapi.yaml), and [Wave 1 design](../design/wave-1-accounts.md) sections 4 and 5.

## In scope

1. **Login screen** at `/login`.
2. **Automatic login after registering**, using the details just typed. If it fails, go to `/login`.
3. **Signed-out handling.** Today and Calendar call `GET /me` first and show a loading state. On `UNAUTHENTICATED`, go to `/login?next=…`. The same applies when any later request from Today or Calendar returns that code. Login and register never redirect, because their own first request also returns it.
4. **Navigation.** Sidebar on wide screens and bottom bar on narrow ones, with Today and Calendar and the current page marked. The account name and "Log out" go in the header.

No new dependencies.

## Not in scope

Settings, forgotten password, visual design beyond layout.

## Rules that are easy to miss

- **`next` accepts only a path inside this app.** Otherwise a crafted link could send someone to another site after login. Refuse `//example.com`, `/\example.com` and full addresses.
- **`BAD_CREDENTIALS` is also a 401.** It shows a message on the login screen and must not cause a redirect.
- **Private data is fetched in the browser**, never in a server component (ADR 0004).
- **Logging out clears everything held in memory**, so the next person on that device sees nothing. If logging out fails for any reason except an ended session, the person stays logged in and can retry.
- **A failed connection is not a signed-out visitor.** Offer a retry.

## Acceptance

Run in Chromium and WebKit, against the stub API.

| # | Given | When | Then |
|---|---|---|---|
| 1 | A signed-out visitor | They open `/calendar` | They reach login, and after logging in they are on Calendar |
| 2 | A wrong password | It is sent | A message appears, and the email stays filled in |
| 3 | `TOO_MANY_ATTEMPTS` | It is returned | The message says how long to wait |
| 4 | `next` set to another site, in each form above | The person logs in | They reach Today |
| 5 | A new registration | It succeeds | Today opens, already logged in |
| 6 | A logged-in person | They log out, then press Back | No private content is shown |
| 7 | A session that ended | Any request runs | The login screen opens |
| 8 | The page loads but the API cannot be reached | Today opens | A retry is offered, with no redirect |
| 9 | Narrow and wide windows | Navigation is used by keyboard | Both layouts work, and the current page is announced |

## Commands and return

As in [ID-01W](ID-01W.md). Do not commit.
