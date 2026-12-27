# ID-01A · Invitations and registration

| | |
|---|---|
| Release | v0.1, wave 1 |
| Status | In progress |
| Lead | Opus 5.6 |
| Implementer | API developer, Sonnet 5.6 |
| Depends on | ENV-01A |
| Paths | `apps/api/**`, `.github/workflows/api.yml` |

## Goal

James runs a command and gets a one-time link. The person who receives it can create an account with it, once. Every other endpoint is closed.

Read first: [Wave 1 design](../design/wave-1-accounts.md), [`contracts/openapi.yaml`](../../contracts/openapi.yaml), [Architecture](../ARCHITECTURE.md) sections 2, 6 and 7, and "For developers" in [Delivery](../DELIVERY.md).

## In scope

1. **Closed by default.** One `SecurityFilterChain` in the base package. Public: `GET /actuator/health` and `POST /api/v1/auth/register`. Everything else needs a login.
2. **CSRF** with Spring's `csrf.spa()`, using the cookie name and settings in the design.
3. **Error format** for every failure, including those raised inside Spring Security and for unknown routes.
4. **Request ids.** Made by the server for each request, added to the log context and to the `X-Request-Id` response header.
5. **`POST /auth/register`**, as in the contract.
6. **The invite command.**
7. **Migrations.** `V002__identity.sql`: `users`, `allowed_accounts`. `V003__onboarding.sql`: `onboarding_progress`.
8. **Boundary rules 8 to 10**, each with a bad example. Also extend rule 6 to `new Date()`, `System.currentTimeMillis()`, `Clock.system*()`, and creating a `SecureRandom` (`new`, `getInstance` or `getInstanceStrong`). Let rule 1 accept exactly the JDK classes named in Architecture section 7, not their packages.
9. **A `local` profile.** See below.

**New dependencies allowed:** `spring-boot-starter-security`, and the test starters `spring-boot-starter-security-test` and `spring-boot-starter-webmvc-test`, all without a version. Ask before adding any other.

## Not in scope

Login, logout, sessions, `GET /me`, `@CurrentOwner`, attempt limits (all ID-03A). Time zone, settings and categories (PREF-01A). Password reset (ID-02A). Sending email.

## Where the code goes

| Package | Contents |
|---|---|
| `shared` | `OwnerId`, `Failure`, `FieldError`, `FieldErrors` |
| `shared.web` | Failure translator, request id filter |
| `identity` | `AccountCreation`, `NewAccount`, `AccountSummary` |
| `identity.domain` | `EmailAddress`, `NewPassword`, `DisplayName`, `InvitationToken` |
| `identity.application` | Implementation of `AccountCreation`, `InvitationService`, repository interfaces, `PasswordHasher` |
| `identity.infrastructure` | JPA, bcrypt, `InviteCommand` |
| `onboarding.web`, `.application`, `.infrastructure` | `RegistrationController`, `RegisterAccountService`, the progress row |

The controller is in `onboarding` although its path starts with `/auth`. Registration creates data in several modules, and only `onboarding` may depend on them.

## Method contracts

| Method | Contract |
|---|---|
| `AccountCreation.createInvited(NewAccount)` → `AccountSummary` | `Propagation.MANDATORY`. Order: validate all fields, claim, hash, insert |
| `RegisterAccountService.register(RegisterCommand)` → `AccountSummary` | Opens the transaction. Creates the account, then the onboarding row |
| `InvitationRepository.claim(EmailAddress, digest, now)` → `boolean` | The single `UPDATE` from the design. Never read first |
| `InvitationService.invite(EmailAddress)` → `InvitationToken` | Replaces an earlier invitation for that address. Refuses if an account exists |
| `Failure` | Unchecked. Holds a kind, a code and field errors. Knows nothing about HTTP. Add only the kinds this ticket uses |

**Reporting several field errors at once.** Each value type, such as `EmailAddress.of(raw)`, throws a `Failure` holding one error for its field. `FieldErrors` runs each check, collects those failures, and throws one `INVALID_FIELDS` failure if there were any. The rule stays in the value type, and the person sees every problem at once.

## Rules that are easy to miss

- **Email:** `EmailAddress.of` is the only place that trims and lowercases. Use `Locale.ROOT`. The database checks that the column is lowercase.
- **Password length:** at least 15 characters counted as code points, and at most 72 bytes in UTF-8. Convert to Unicode NFC first, because the same accented letter can be typed as different bytes on different devices. Do not trim it.
- **A duplicate email** at insert returns `INVITATION_INVALID`.
- **Random values and time** are passed into `domain`, never read there.
- **Secrets in logs:** every type holding a password or token, including request bodies, redacts it in `toString`.
- **Spring's defaults to switch off:** the generated default user, and the request cache, which would create a session for every refused request. No response may set a `JSESSIONID` cookie.
- **Ids** are `UUID.randomUUID()`, made in `application`.

## The invite command

```bash
./mvnw spring-boot:run -Dspring-boot.run.arguments="invite sam@example.com"
```

- Runs without starting a web server, prints the link once to standard output, and exits. The exit code is not zero on failure. The token never goes through the logger.
- Turns Flyway off, so running it from a newer checkout cannot change the production database. Hibernate's schema check still catches a mismatch.
- The link starts with the `app.web-origin` property, which is `http://localhost:4310` locally.

## The `local` profile

Move the Compose database settings to `application-local.properties`, and add there `server.address=127.0.0.1`, plain cookie names and non-`Secure` cookies. `./mvnw spring-boot:run` turns the profile on by itself.

Without the profile, cookies are secure and a missing database setting stops startup. A deployment that forgets a setting must fail, not run with development values.

## Acceptance

Automate all of these. Database cases run on PostgreSQL.

| # | Given | When | Then |
|---|---|---|---|
| 1 | A valid invitation | Sam registers | 201 with `Location`. The user and onboarding row exist, and the password is stored as a bcrypt hash |
| 2 | That invitation, already used | It is used again | 422 `INVITATION_INVALID` |
| 3 | A valid invitation | Two registrations arrive at the same moment | Exactly one account exists |
| 4 | A valid invitation | Creating the onboarding row fails | No user exists, and the invitation still works |
| 5 | An unknown token, an expired one, one for another address, and an address that already has an account | Each is used | Same status, code and title for all four |
| 6 | An invalid token | Registration runs | The password hasher is never called |
| 7 | A bad email, a short password and a blank name together | Sam registers | 422 with all three field errors, and the invitation still works |
| 8 | Passwords of 14 and 15 characters, and of 72 and 73 bytes | Each is checked | Only 15 characters and 72 bytes pass |
| 9 | No CSRF header | `POST /auth/register` | 403 `CSRF_INVALID` |
| 10 | No cookies | `GET /api/v1/me` | 401 `UNAUTHENTICATED`, and the CSRF cookie is set |
| 11 | A test-only endpoint with no access rule | It is called | 401 |
| 12 | Unreadable JSON, and an unexpected exception | Each occurs | 400 `MALFORMED_REQUEST` and 500 `INTERNAL`, in our format, with no internal details |
| 13 | Any failure | It is returned | `requestId` matches the header and the log line |
| 14 | A full invitation and registration | Logs are captured | They contain neither password nor token |
| 15 | No `local` profile | The CSRF cookie is set | It is named `__Host-csrf`, with `Secure`, `Path=/`, `SameSite=Lax` and no `Domain` |
| 16 | An address invited twice | The first link is used | 422. The second link works |
| 17 | Each new or changed boundary rule | Its bad example is checked | A violation is reported. For rule 1, another `java.security` class is refused |

By hand: run the invite command against the Compose database, register with the link's token using `curl`, and include the output with the token removed.

## Commands

```bash
docker compose up -d --wait
cd apps/api && ./mvnw verify
```

## Return

The report described in [Delivery](../DELIVERY.md). Do not commit.
