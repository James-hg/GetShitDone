# Wave 1 design: invitations, login and sessions

**Status:** accepted by James · 27 December 2026 · Covers ARCH-08, and the wave 1 parts of ARCH-05 and ARCH-06 · Drafted by Opus 5.6

Astra 6.3 has not reviewed this. Read [ADR 0004](../adr/0004-one-origin-for-web-and-api.md) first: the browser reaches the API through the web app's own address.

## 1. Getting invited

James runs a command on their own computer:

```text
invite sam@example.com
→ https://plan.example.com/register#invite=q7Rk…   valid for 7 days, shown once
```

James sends Sam the link directly. The app sends no email in v0.1.

| Decision | Reason |
|---|---|
| A command, not an admin page | No public page exists that could create accounts. The free host has no shell, so the command runs locally against the production database |
| The link is tied to one email address | Someone who finds the link must also know which address it was made for |
| Token is 32 random bytes. Only its SHA-256 digest is stored | A leaked database contains no usable links. A fast digest is safe because the token cannot be guessed |
| Token sits after `#` in the link | Browsers never send that part to a server, so it stays out of access logs |
| Inviting the same address again replaces the old link | At most one working link per person |

## 2. Registering

Sam opens the link and enters an email, password and display name. PREF-01 adds the time zone, together with the table that stores it.

1. `RegisterAccountService` opens one transaction.
2. `identity` validates the fields, then claims the invitation.
3. Only then does it hash the password and insert the user.
4. The onboarding row is created. PREF-01 will add settings and categories here.
5. The transaction commits. The web app then logs Sam in with the details just entered.

If any step fails, everything rolls back, including the claim, so the link still works.

**Claiming is a single statement:**

```sql
UPDATE allowed_accounts SET used_at = :now
WHERE email = :email AND token_digest = :digest AND used_at IS NULL AND expires_at > :now
```

One changed row means success. Reading first and updating afterwards would let two simultaneous requests both see an unused invitation. Tested on PostgreSQL 18 with two requests at once: when the first commits, the second gets nothing. When the first rolls back, the second succeeds.

**One error for every invitation problem.** A wrong address, used link, expired link or unknown token all return `INVITATION_INVALID`. Different messages would reveal which addresses are invited or registered.

**Claim before hashing.** Hashing is deliberately slow, so a made-up token must not be able to trigger it.

## 3. Passwords

| Decision | Reason |
|---|---|
| At least 15 characters, with no rules about symbols or digits | The [current NIST guideline](https://pages.nist.gov/800-63-4/sp800-63b/passwords) for accounts protected by a password alone. A short phrase qualifies |
| At most 72 bytes | bcrypt ignores anything longer. We reject it and do not silently cut it. Accented letters use 2 or 3 bytes each. Text is first converted to one standard form (Unicode NFC), so the same password matches on every device |
| bcrypt at strength 10, through Spring's encoder | Took about 1.2 seconds when limited to the free host's 0.1 CPU. Strength 12 took about 2.9. Measured once with PostgreSQL's bcrypt, so OPS-01 repeats it with ours. The stored value names its algorithm, so it can be changed later |

## 4. Logging in

| Step | Why |
|---|---|
| Normalize the email: trim and lowercase | `Sam@` and `sam@` are the same person |
| Refuse after 10 failures in 15 minutes for that address | Stops guessing. Counted in memory, because there is one API instance |
| Check the password even when the address is unknown, against a fixed dummy hash | Otherwise a fast answer would reveal that no such account exists |
| Return the same `BAD_CREDENTIALS` for a wrong address or password | Same reason |
| Issue a new session id | Prevents an attacker from planting a known id before login |
| Save only the account id in the session | See below |

### What the session stores

Sessions live in PostgreSQL through Spring Session. The free API sleeps after 15 minutes, and sessions kept in memory would vanish each time.

Spring saves session contents as serialized Java objects. If we stored our own `Account` class, renaming one of its fields later could break every saved login. We store the account id as plain text, so our own classes are never in there. It also keeps the email and password hash out of the session table.

### How long it lasts

| Limit | Value | Enforced by |
|---|---|---|
| Unused | 30 days | Spring Session |
| Total | 90 days from login | `SessionAgeFilter`, because Spring Session has no such limit |
| Cookie in the browser | 90 days | Browser |

The cookie must use the longer limit. Spring sends it only when a session starts, so a 30-day cookie would expire on day 30 even for someone who uses the app daily.

### Cookies

| Cookie | Settings |
|---|---|
| `__Host-session` | `Secure`, `HttpOnly`, `SameSite=Lax` |
| `__Host-csrf` | `Secure`, `SameSite=Lax`, readable by our own script |

The `__Host-` prefix makes the browser refuse a cookie set by any other subdomain. That matters because James's domain may host other sites. Local development uses plain names, because WebKit may reject `Secure` cookies over `http://localhost`.

### Protection against forged requests (CSRF)

The web app copies the `__Host-csrf` value into a header on every change. Another site can make a browser send our cookies but cannot read them, so it cannot produce the header. This uses Spring Security's built-in support for single-page apps.

It replaces the baseline's `GET /auth/csrf`, which would store a session for every visitor who merely opened the login page.

## 5. Endpoints

All are under `/api/v1`.

| Endpoint | Success | Failures |
|---|---|---|
| `POST /auth/register` | 201, account summary | 422 `INVITATION_INVALID` or `INVALID_FIELDS` |
| `POST /auth/login` | 200, account summary | 401 `BAD_CREDENTIALS`, 429 `TOO_MANY_ATTEMPTS` |
| `POST /auth/logout` | 204 | |
| `GET /me` | 200, account summary | 401 `UNAUTHENTICATED` |

Any change without a valid CSRF header returns 403 `CSRF_INVALID`. Every other endpoint requires login unless it is listed as public, so a forgotten rule fails closed.

**Error format for the whole API:**

```json
{
  "status": 422,
  "code": "INVALID_FIELDS",
  "title": "Some fields need attention",
  "fieldErrors": [{ "field": "password", "code": "TOO_SHORT", "message": "Use at least 15 characters" }],
  "requestId": "0b9c…"
}
```

The web app decides what to do from `code`, never from the wording. The same `requestId` appears in the server log.

## 6. Tables

| Table | Columns |
|---|---|
| `users` | `id` uuid primary key, `email` unique and lowercase, `password_hash`, `display_name`, `created_at` |
| `allowed_accounts` | `email` primary key, `token_digest`, `expires_at`, `used_at`, `created_at` |
| `onboarding_progress` | `owner_id` primary key and foreign key, `completed_at` |
| `spring_session`, `spring_session_attributes` | Copied exactly from Spring Session 4.2.0 |

- Ids are random UUIDs (version 4) created by the application. The JDK provides them, and they reveal nothing about creation time.
- Spring Session clears expired rows every minute by default. We run it hourly to avoid needless database use.

## 7. Method contracts

| Method | Contract |
|---|---|
| `EmailAddress.of(String)` | Domain. Trims, lowercases and checks shape. The only place an email is normalized |
| `InvitationToken.generate(SecureRandom)` and `digest()` | Domain. `toString` is redacted |
| `InvitationService.invite(EmailAddress)` → `InvitationToken` | Operator command only, which builds the link. Refuses an address that already has an account |
| `AccountCreation.createInvited(NewAccount)` → `AccountSummary` | `identity`'s public interface. Must run inside the caller's transaction. Claims, hashes, inserts |
| `RegisterAccountService.register(RegisterCommand)` → `AccountSummary` | `onboarding`. Opens the transaction |
| `SignInService.signIn(EmailAddress, String password)` → `Account` | Checks limits and password. No transaction, so no database connection is held during the slow hash. Knows nothing about cookies |
| `SessionStarter.start(OwnerId, request, response)` | `identity.web`. New session id, new CSRF token, save |
| `PasswordHasher.hash` and `matches` | Interface in `application`. Spring's encoder implements it in `infrastructure` |
| `@CurrentOwner OwnerId` | Reads the account id from the session. Other modules never import `identity` |

**Two steps in `SessionStarter` fail silently if forgotten.** Without the explicit save, login returns 200 but the next request is anonymous. Without the new session id, everything works but the planted-id attack is possible. Each gets its own test.

**Passwords and logs.** Java records print all their fields in `toString`, so logging a login request would log the password. Every type holding a password or token overrides `toString`, and a test checks each one.

**Why not Spring's own login classes?** Its hashing, session, CSRF and access rules are all used. Only the credential check is ours: about ten lines in plain sight, where the built-in version needs three adapter classes to reach the same result.

## 8. Changes to the baseline

| Baseline | Now |
|---|---|
| Cookie on the API host, with CORS | One origin (ADR 0004) |
| `GET /auth/csrf` | Removed. The token arrives as a cookie |
| Nothing about forgotten passwords | **Gap, now filled.** James runs a command that creates a one-time reset link, using the same mechanism as invitations. It also ends that person's sessions. Added to ID-02 |
| "Recheck disabled accounts" | Moved to ID-02. Nothing can disable an account yet. It will end that account's sessions at once |

## 9. Tickets

One ticket would be too large to review well, so wave 1 becomes two per developer.

| Order | API developer | Web developer |
|---|---|---|
| 1 | ID-01A: error format, closed-by-default security, CSRF, invitations, registration | ID-01W: typed client, forwarding rule, register screen |
| 2 | ID-03A: login, logout, sessions, `GET /me` | ID-03W: login, logout, signed-out handling, navigation |

The contract is [`contracts/openapi.yaml`](../../contracts/openapi.yaml). The tickets are [ID-01A](../tickets/ID-01A.md), [ID-01W](../tickets/ID-01W.md), [ID-03A](../tickets/ID-03A.md) and [ID-03W](../tickets/ID-03W.md).

## 10. Accepted risks

- A flood of login attempts for random addresses could slow the API, since each check uses CPU.
- Someone who knows an address can block new logins for it for 15 minutes. Existing sessions keep working.
- Restarting the API resets the failure counts.
- A stolen session table would contain usable session ids until they expire. This is Spring Session's standard behaviour.

## 11. Tests that decide whether this works

1. The same invitation used twice at once creates one account.
2. A failure after the user is inserted leaves no user and a working invitation.
3. The session id changes at login, and the old one stops working.
4. Login survives an API restart.
5. A session is refused on day 31 unused, and on day 91 even if used daily.
6. A change without the CSRF header is refused, including login and register.
7. A new endpoint with no access rule requires login.
8. No password, token or session id appears in the logs of a full register, login and logout.
