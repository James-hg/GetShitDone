# ID-03A · Login and sessions

| | |
|---|---|
| Release | v0.1, wave 1 |
| Status | In progress |
| Lead | Opus 5.6 |
| Implementer | API developer, Sonnet 5.6 |
| Depends on | ID-01A |
| Paths | `apps/api/**` |

## Goal

A registered person can log in, stay logged in while the free API sleeps and restarts, and log out.

Read first: [Wave 1 design](../design/wave-1-accounts.md) sections 4 and 7, and [`contracts/openapi.yaml`](../../contracts/openapi.yaml).

## In scope

1. `POST /auth/login`, `POST /auth/logout` and `GET /me`, as in the contract.
2. Spring Session on PostgreSQL. `V004__sessions.sql` holds the unchanged script from the resolved Spring Session version. Spring must not create the tables itself.
3. The session cookie, and the 30 and 90 day limits.
4. The limit on failed logins.
5. `@CurrentOwner OwnerId`, resolved in `shared.web` from the authentication's name alone.

**New dependency allowed:** `spring-boot-starter-session-jdbc`, without a version.

## Not in scope

Log out everywhere, account deletion, password reset, disabling accounts (all ID-02A).

## Method contracts

| Method | Contract |
|---|---|
| `SignInService.signIn(EmailAddress, String password)` → `Account` | Order: check the limit, read the account, compare the password. No transaction. Does not know about HTTP or cookies |
| `SignInAttempts` | Interface in `application`, held in memory in `infrastructure`. 10 failures in 15 minutes per address. Checks and counts in one atomic step, so simultaneous guesses cannot all pass. A refused attempt is not counted. Success clears the count. Holds a bounded number of addresses |
| `SessionStarter.start(OwnerId, request, response)` | Ends any existing session and creates a new one, so the 90 days restart. New CSRF token, then save explicitly |
| `SessionAgeFilter` | Ends a session 90 days after it was created |

## Rules that are easy to miss

- **Unknown address:** compare against a fixed dummy hash, so that it takes as long as a wrong password.
- **Convert the password to Unicode NFC before comparing it**, as `NewPassword` does when registering. Otherwise some accented passwords fail on some devices. Test one. Do not apply the length rules at login.
- **A malformed email at login** returns `BAD_CREDENTIALS`, not a field error.
- **The session holds only Spring's and the JDK's own types.** The principal is the account id as a `String`, with no credentials.
- **Cookie lifetime is 90 days**, longer than the 30 day unused limit. The design explains why.
- **Clean up expired sessions hourly**, not every minute.
- **Time** comes from an injected `Clock`, so tests need not wait. Spring Session reads the system clock itself, so the 30 day test moves the stored row's times into the past.

## Acceptance

| # | Given | When | Then |
|---|---|---|---|
| 1 | A registered account | Sam logs in with `SAM@example.com` and spaces around it | 200, and `GET /me` then works |
| 2 | A session id from before login | Sam logs in | The id changes, and the old one is refused |
| 3 | A logged-in session | The API restarts | The session still works |
| 4 | An unknown address, and a wrong password | Each logs in | Identical responses, and the hasher runs in both cases |
| 5 | 10 failures for an address | An 11th attempt uses the right password | 429 with `Retry-After`. It works again after 15 minutes. Another address is unaffected |
| 6 | A session unused for 30 days | It is used | 401 |
| 7 | A session used daily | Day 91 arrives | 401 |
| 8 | A logged-in session | Sam logs out | 204, the cookie is cleared, and the old cookie is refused |
| 9 | The CSRF token from before login | It is sent after login, with the new cookie | 403. The new one works |
| 10 | Production settings | Sam logs in | The cookie is `__Host-session` with `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`, 90 days and no `Domain` |
| 11 | A stored session | Its attributes are read | They contain no class of ours, no email and no hash |
| 12 | Register, login and logout | Logs are captured | No password, token or session id appears |

## Commands and return

As in [ID-01A](ID-01A.md). Do not commit.
