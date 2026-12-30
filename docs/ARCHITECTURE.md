# Architecture

ARCH-01 · v0.1 Calendar Foundation · **Status: accepted by James** · 23 December 2026

| Track | State |
|---|---|
| Design | Accepted. Reasons are in [ADR 0001](adr/0001-module-and-dependency-boundaries.md). Time handling follows [ADR 0002](adr/0002-local-time-is-the-record.md) |
| Implementation | Registration by invitation, in `identity` and `onboarding`. Nothing else yet |
| Verification | Boundary rules 1 to 6, 8 to 10 and the clock-rule test run in CI. `SourceTime` and `TimedRange` have only been tried in scratch files |

The Java base package is `com.getshitdone`. Versions and repository layout are in [ADR 0003](adr/0003-toolchain-and-repository-layout.md).

## 1. Modules

Five business modules, plus a small `shared` package that all of them may use.

```mermaid
flowchart TD
    onboarding --> identity
    onboarding --> preferences
    onboarding --> calendar
    feed --> calendar
```

An arrow means "imports the public interface of". Anything not drawn is forbidden. `identity`, `preferences` and `calendar` do not know about each other.

### Ownership

Only the owning module reads or writes its tables. This covers all 18 logical tables from CF-06.

| Module | Owns | Tables |
|---|---|---|
| `identity` | Accounts, invitations, login, logout, sessions, account deletion | `users`, `allowed_accounts`, `spring_session`, `spring_session_attributes` |
| `preferences` | Account zone, defaults, working week, extra hours, sleep | `user_preferences`, `weekly_working_periods`, `availability_overrides`, `sleep_preferences`, `sleep_overrides` |
| `calendar` | Items, categories, recurrence, exceptions, travel, notifications, checklists, undo, retry keys | `calendar_items`, `categories`, `recurrence_rules`, `recurrence_exceptions`, `travel_reservations`, `reminders`, `checklist_items`, plus the Appendix B refinements (checklist completions, occurrence overrides, key aliases, undo records, retry records) |
| `feed` | Private Apple subscription, its secrets and ICS output | `calendar_subscriptions` |
| `onboarding` | Registration flow and first-run progress | `onboarding_progress` |

`calendar` is large because its tables change together. Splitting a series updates the rule, exceptions, notifications, completions and aliases in one transaction. Dividing those tables between modules would mean one module writing another's data.

A foreign key to `users` is allowed from any module. Java objects refer to other modules by id only, never through a JPA association.

### How the four undecided areas get their data

| Area | Answer |
|---|---|
| Availability | Stored working hours and sleep live in `preferences`, beside the zone needed to interpret them. Nothing in v0.1 computes free time. When v0.3 does, that calculation becomes its own module reading `preferences` and `calendar` |
| Reminders | Part of a calendar item. Returned with each occurrence. No server-side delivery in v0.1 |
| Integration (feed) | Calls `calendar`'s `OccurrenceQuery`. It never sees item tables or expands recurrence itself |
| Onboarding | Calls one setup method on each of `identity`, `preferences` and `calendar`, inside one transaction |

**The 62-day and 5,000-result limits belong to the `/occurrences` controller.** The feed needs 90 days back and 365 forward, so a limit inside the shared query would break it. Each caller passes its own bounds.

## 2. Layers inside a module

```text
com.getshitdone.calendar                  public interface for other modules
com.getshitdone.calendar.web              controllers, request and response bodies
com.getshitdone.calendar.application      use cases, repository interfaces, transactions
com.getshitdone.calendar.domain           business rules in plain Java
com.getshitdone.calendar.domain.recurrence
com.getshitdone.calendar.infrastructure   JPA entities and repository implementations
```

The handoff calls the HTTP layer "API". It is named `web` here because "API" could also mean a module's Java interface. Create a package when its first class is written, not before.

| Layer | May import | Must not import |
|---|---|---|
| Module root | `java.*`, `shared` | Its own sub-packages, Spring, JPA |
| `web` | Own `application`, own `domain` for reading, public types of modules it may use (section 1), `shared`, Spring Web, Spring Security, servlet types | `infrastructure`, JPA |
| `application` | Own `domain`, own root, permitted module roots, `shared`, Spring's `@Service` and `@Transactional` | `web`, `infrastructure`, JPA, HTTP types |
| `domain` | `java.lang`, `java.time`, `java.util`, a few named JDK classes (section 7), own `domain`, `shared` | Spring, JPA, HTTP, every other layer |
| `infrastructure` | Own `application` and `domain`, `shared`, JPA, Spring Data | `web` |

`domain.recurrence` must not import item classes. It turns a rule and a window into dates and knows nothing else, so it can be tested alone.

**Runtime calls and source imports point in different directions.** At runtime `CreateItemService` calls `JpaItemRepository`. In source, the service knows only the `ItemRepository` interface, and `JpaItemRepository` imports that interface in order to implement it. That is why the use case can be tested without PostgreSQL.

### What goes in `shared`

| Type | Why it is shared |
|---|---|
| `OwnerId` | Every module scopes its data by owner |
| `Failure` | Every module reports business failures, and one translator turns them into HTTP |
| `RegionZone` | `preferences` and `calendar` both check time zone names |
| `shared.web`: `@CurrentOwner`, the failure translator, request id | Every controller needs them. `domain` may not import this sub-package |

Nothing else enters `shared` until two modules need it.

## 3. Frontend boundary

- Components call a typed API client and never call `fetch` directly.
- TanStack Query holds server data, inside the signed-in frame only ([wave 2 design](design/wave-2-settings.md), section 7).
- Today and Calendar both use one `occurrences` query module and never import each other.
- After an edit, every cached window containing the affected dates is refetched.
- The browser reaches the API through the web app's own address ([ADR 0004](adr/0004-one-origin-for-web-and-api.md)). Private data is still fetched only in the browser, never in server components, so that it cannot end up in a cached page.

## 4. Walkthrough: create one timed event

James saves "Java lecture", Monday 4 January 2027, 09:00 to 11:00 in America/Vancouver.

| # | Where | What happens | If it fails |
|---|---|---|---|
| 1 | Browser | Sends `POST /api/v1/items` with cookie, CSRF header and `Idempotency-Key` | |
| 2 | Spring Security | Resolves the session to an account and checks CSRF | 401 or 403 |
| 3 | `ItemController` | Parses JSON into a request, then builds a `CreateItemCommand` | 400 for an unreadable value such as `"startLocal": "banana"` |
| 4 | `CreateItemService` | Transaction opens | |
| 5 | `RetryRecords` | Claims the key for this owner. A known key returns the first result and stops here | 409 if the key was used for different content |
| 6 | `CategoryRepository` | If a category was supplied, finds it by owner and id | 422 on `categoryId`, identical for missing and foreign |
| 7 | `CalendarItem` | Applies title, time and type rules | 422 with field errors |
| 8 | `JpaItemRepository` | Inserts and flushes, so constraint errors surface here | Rollback |
| 9 | `RetryRecords` | Records the new item's id against the key | Rollback |
| 10 | Transaction proxy | Commits as `create` returns | Rollback, 500, nothing saved |
| 11 | `ItemController` | Returns 201 with `Location`, the resource and `ETag` | |
| 12 | Browser | Refetches affected windows. Today and Calendar each show the item once | |

The key is claimed first so that a retry returns the original result even if the category has since been deleted. Because the claim shares the transaction, a failed request releases its key and can be corrected and resent.

### Where each rule lives

| Concern | Home | Backstop |
|---|---|---|
| Title nonblank, up to 255 | `domain` | Database check |
| End after start | `domain`, `TimedRange` | Database check |
| Local time exists in its zone | `domain`, `SourceTime` | None |
| Owner isolation | Session supplies `OwnerId`. Every repository query includes it | Composite foreign keys on owner and id |
| Rollback | `application`, `@Transactional` | |
| HTTP status codes | `web` and `shared.web` only | |

Request bodies check shape only. Business rules are written once, in `domain`, so a caller that bypasses HTTP cannot bypass them.

### A second caller

- **Another HTTP client**, such as a phone shortcut, calls the same endpoint. Nothing changes.
- **Another module**, such as the provisional v0.5 roadmap import, needs an interface in `calendar`'s root package that `CreateItemService` implements. Add it when that caller exists.

## 5. Method contracts

### `ItemController.create`

```java
ResponseEntity<ItemResponse> create(@CurrentOwner OwnerId owner, IdempotencyKey key, CreateItemRequest body)
```

- **Visibility:** package-private. Only Spring calls it.
- **Changed from the handoff:** takes `OwnerId`, not `Principal`. A `Principal` carries a name, so every controller would need its own lookup to get the id.

### `CreateItemService.create`

```java
@Transactional
public CalendarItem create(OwnerId owner, CreateItemCommand command, IdempotencyKey key)
```

- **Guarantee:** on return the item and its retry record are both committed. On any exception neither exists.
- **Failures:** unchecked exceptions. Spring rolls back on these by default but commits on checked exceptions, so a checked exception here could save half the work.
- **`OwnerId`, not `UUID`:** with raw UUIDs, swapping an owner and a category id still compiles. This is the mistake most likely to leak data between accounts.
- **Changed from the handoff:** returns the immutable `CalendarItem` in place of a separate `CreatedItem`. One creation already has five shapes: request, command, domain object, JPA entity and response.
- **Watch for:** Spring opens the transaction in a proxy around the object. A call from another method of the same class skips the proxy and gets no transaction.
- **Cost:** a small, fixed number of database round trips. The pure rules are constant time apart from the title length.

```text
create(owner, command, key):
    claim = retryRecords.claim(owner, key, command.fingerprint())
    if claim is a replay:            return the original result
    if claim has different content:  fail CONFLICT
    category = if command.categoryId is present:
                   categories.find(owner, id), or fail INVALID on categoryId
    item  = CalendarItem.create(newId, owner, command values, category)
    saved = items.insert(item)
    retryRecords.complete(owner, key, saved.id)
    return saved
```

### Category lookup

The handoff's `resolveCategory` returned an empty `Optional` for "none supplied" and failed for "not found". One return type carried two meanings. Here `CategoryRepository.find(OwnerId, UUID)` returns empty only for "not found", and the service calls it only when an id was supplied. No helper is needed.

### `SourceTime` (new)

```java
static SourceTime of(LocalDateTime local, ZoneId zone)
static SourceTime of(LocalDateTime local, ZoneId zone, ZoneOffset chosen)
Instant instant()
```

The handoff says to resolve the zone first but names no method for it. `of` is strict: it rejects a local time that the clocks skip, and suggests a valid one. `instant()` is lenient: it always produces an answer, because it runs while a calendar is being displayed.

The local time and zone are what we store. The instant is worked out from them. [ADR 0002](adr/0002-local-time-is-the-record.md) has the full contract and reasons.

### `TimedRange`

```java
record TimedRange(Instant start, Instant end) {
    TimedRange { if (!end.isAfter(start)) throw ...; }
}
```

- **Changed from the handoff:** no `TimedRange.of`. A record's constructor is as visible as the record, so a factory could be bypassed. Validating in the constructor means no invalid range can exist.
- **Why instants:** on 7 November 2027 in Toronto, 01:30 to 01:30 can be a real one-hour event because the clocks go back. Comparing clock readings rejects it. Comparing instants accepts it.
- **Stored as:** local start plus duration, so a later rule change cannot make a saved range invalid.
- **Not covered:** point reminders and all-day dates. ARCH-02 gives them separate types.

### `ItemRepository.insert`

```java
CalendarItem insert(CalendarItem item)
```

- **Changed from the handoff:** `insert`, not `save`. `save` means "insert or overwrite". Creation must fail on an existing id, and `update` (CAL-03) must check a version.
- **Id:** generated by the application, not the database. The retry record can refer to it, and tests are repeatable.
- **Returns:** the item with its stored version, which becomes the ETag.

### `OccurrenceQuery.find`

```java
public interface OccurrenceQuery { List<Occurrence> find(OwnerId owner, DateWindow window, int maxResults); }
```

The one read path for Today, Calendar and the feed, and `calendar`'s first public type. `DateWindow` and `Occurrence` are in the root package beside it, because the root may not use `domain`. Each caller sets its own limits. For screens they are 62 days and 5,000 results.

## 6. Work that crosses modules

**Registration** creates data in four modules at once. `onboarding` calls each in turn:

```java
@Transactional
public AccountSummary register(RegisterCommand command) {
    AccountSummary account = accounts.createInvited(...);  // identity: uses the invitation exactly once
    OwnerId owner = account.id();
    preferences.createDefaults(owner, command.zone());
    categories.createDefaults(owner);                 // calendar
    progress.insert(owner);
    return account;
}
```

The three setup methods use `Propagation.MANDATORY`, so calling one outside a transaction fails immediately and cannot leave a half-built account.

**Account deletion** is the one exception to "only the owner writes". Deleting the `users` row removes owned rows through `ON DELETE CASCADE`, so a module cannot be forgotten. `identity` deletes sessions explicitly because they are not linked by a foreign key. ARCH-05 confirms the details.

## 7. Boundary tests

ArchUnit runs with the ordinary unit tests, so a forbidden import fails CI.

| # | Rule |
|---|---|
| 1 | `domain` depends only on what section 2 lists. The named JDK classes are `SecureRandom`, `MessageDigest`, `NoSuchAlgorithmException`, `Normalizer`, `Charset` and `StandardCharsets` |
| 2 | `web` never depends on `infrastructure`, Spring Data or JPA |
| 3 | `application` never depends on `web`, `infrastructure` or JPA |
| 4 | Other modules may use only a module's root package |
| 5 | Modules contain no cycles, and only the arrows in section 1 exist |
| 6 | `domain` never calls `now()` or `randomUUID()`, and never creates a `SecureRandom`. All are passed in |
| 7 | Every repository method in `calendar` and `preferences` takes `OwnerId` first |
| 8 | From Spring, `application` uses only `@Service` and `@Transactional`, with that annotation's own `Propagation` and `Isolation`. It uses no HTTP types |
| 9 | A module's root package does not depend on its own sub-packages, Spring or JPA |
| 10 | `infrastructure` never depends on `web` |
| 11 | `domain.recurrence` depends only on the JDK, `shared` and itself |

Each rule is paired with a deliberately bad class to prove it can fail. Otherwise a mistyped package name could leave a rule checking nothing.

The rules are in `ArchitectureRules`, and the bad classes are under `apps/api/src/test/java/archfixtures`.

Two lessons from building them:

- Patterns name our own packages. A bare `..domain..` also matches `org.springframework.data.domain`, which would let a Spring class into `domain`.
- Rules 2 and 3 ban Spring Data and Hibernate as well as JPA. Banning JPA alone let a use case hold a `JpaRepository`.

ArchUnit fails a rule that matches no classes, so the production checks allow an empty match until each layer exists. The bad classes still prove the rules work.

Rules 1 to 6 are enforced since ENV-01A, rules 8 to 10 since ID-01A, rule 7 since PREF-01A, and rule 11 since CAL-08A.

## 8. Problems found in the handoff

| # | Problem | Proposed fix |
|---|---|---|
| 1 | **The Java lecture example has the wrong offset.** It uses `-08:00`. British Columbia moved to permanent UTC−07:00 in 2026 ([IANA 2026b](https://www.iana.org/time-zones/releases/2026b)) | Requests send local time without an offset (ADR 0002). Responses use `-07:00`. Use America/Toronto for future clock-change tests, since Vancouver no longer has any |
| 2 | **Older Java gets this wrong.** JDK 24.0.2 and 25.0.1 on James's Mac carry 2025b rules. They treat `-08:00` as correct and `-07:00` as invalid | Use JDK 25.0.4 or later, the first Java 25 update carrying 2026b ([OpenJDK source](https://github.com/openjdk/jdk25u/blob/jdk-25.0.4-ga/src/java.base/share/data/tzdata/VERSION)). CI asserts that Vancouver is `-07:00` on 4 January 2027 |
| 3 | ID-01 must prove that initial data rolls back, but settings and categories arrive in PREF-01 | ID-01 proves rollback with the account, invitation and onboarding row. PREF-01 adds its two calls and extends the test |
| 4 | A retried `POST /subscriptions` cannot return its one-time URL again, because only a digest is stored | Exempt it from replay. ARCH-06 defines what the client sees |
| 5 | A category has a "workload default" and so does each item type. Which wins is unstated | Decided in the [wave 3 design](design/wave-3-first-event.md): explicit value, category, type. Types with a fixed rule ignore both |

## 9. Open questions

**Decided by James**

- 23 December 2026: ARCH-01 accepted, including separate domain and JPA classes.
- 27 December 2026: the [wave 1 design](design/wave-1-accounts.md) for accounts, and one origin for web and API.
- 29 December 2026: the [wave 3 design](design/wave-3-first-event.md) for creating an event and seeing it in Today and Week.
- 30 December 2026: the [wave 4 design](design/wave-4-everyday-editing.md) for editing, undo, all-day items, other kinds, and Day and Month.
- 23 December 2026: a saved 09:00 lecture stays at 09:00 local time when clock rules change. [ADR 0002](adr/0002-local-time-is-the-record.md).

**For later design tickets**

| Question | Ticket |
|---|---|
| Types for timed, point and all-day items | ARCH-02 |
| UUID version, cascade details, columns and index for local-time range queries | ARCH-05 |
| Retry key retention, simultaneous requests, replay after an edit, local-time field names | ARCH-06 |
