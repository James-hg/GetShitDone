# ADR 0001: Module and dependency boundaries

**Status:** accepted by James · 23 December 2026 · Ticket ARCH-01 · Drafted by Opus 5.6

Astra 6.3 has not reviewed this. It builds on the confirmed CF-05 (modular Spring Boot monolith, JPA, PostgreSQL) and CF-06 (18 logical tables) and reopens neither.

## Context

One developer will own this code and wants to be able to explain all of it. v0.1 has 16 feature groups. v0.3 adds a separate scheduling worker that reads calendar and preference data. We need to know where a change belongs and how to test it, without paying for structure we do not use.

Java's compiler cannot enforce these boundaries for us. Once a feature is split into sub-packages, classes used between them must be `public`, which makes them visible everywhere.

## Decisions

1. **Five modules:** `identity`, `preferences`, `calendar`, `feed`, `onboarding`. Only `feed` and `onboarding` depend on other modules.
2. **Feature first, then layers.** A layer package exists only once it has a class in it.
3. **A module's root package is its public interface.** Its sub-packages are private to it.
4. **`domain` is plain Java. `application` may use Spring's `@Service` and `@Transactional`,** and nothing else from Spring.
5. **Domain classes and JPA entities are separate.** Mapping happens in `infrastructure`.
6. **Interfaces exist at two kinds of boundary:** repositories, owned by the `application` code that calls them, and a module's public interface. Services have no interface of their own.
7. **Every owner-scoped operation takes an `OwnerId`** obtained from the session.
8. **Business failures are unchecked exceptions** with a kind and a code. One shared class translates them to HTTP.
9. **Registration is explicit orchestration in one transaction. Account deletion uses database cascades.**
10. **ArchUnit enforces the rules in CI.**

## Alternatives considered

| Decision | Alternative | Why not |
|---|---|---|
| 1 | Separate `availability` module | Working hours and sleep need the account zone, and nothing in v0.1 computes free time. The module would only add a dependency |
| 1 | Separate `recurrence` module | Splitting a series writes calendar tables in one transaction, so it would write another module's data |
| 1 | Registration inside `identity` | `identity` would depend on `preferences` and `calendar`, putting every other module beneath login |
| 2 | Top-level `controllers`, `services`, `repositories` packages | One feature change would touch every folder, and any service could reach any repository |
| 3, 10 | One Maven or Gradle module per feature | The compiler would enforce boundaries between features, which is stronger. The cost is five build files and slower restructuring while boundaries are still moving |
| 10 | Spring Modulith | It checks cycles and module internals with less code, but not our layer rules. The package layout follows its default convention, so adding it later is cheap |
| 4 | Hide transactions behind our own interface | It protects against leaving Spring, which CF-05 has already ruled out |
| 5 | Put JPA annotations on domain classes | Much less mapping code. JPA requires a no-argument constructor and works best with mutable fields, which would let invalid items exist |
| 6 | An interface for every service | Each would have one implementation. It adds a file and a jump when reading |
| 8 | Return a result object for failures | Failures become visible in the signature, but each use case must then remember to roll back |
| 9 | Publish an "account created" event | Modules stay unaware of each other, but nobody can read the registration steps in one place |

## Consequences

**Gains**

- Business rules run in tests without Spring or PostgreSQL.
- A forbidden import fails the build and does not depend on a reviewer noticing.
- The v0.3 scheduler has two clear places to read from.

**Costs**

- One item has five shapes: request, command, domain object, JPA entity and response. Adding a field can touch all five. This is the largest ongoing cost.
- `calendar` will hold most of the code. `domain.recurrence` stays isolated to limit that.
- Boundary mistakes appear when tests run, not while typing.
- Cascading deletes cross module ownership. The exception is written down so that it is not copied elsewhere.

**Cost of changing our minds**

| Decision | Effort to reverse |
|---|---|
| 3, 6, 10 | Low. Move files or add a test |
| 1, 8, 9 | Moderate. Contained in a few classes |
| 5 | High once `calendar` exists. This is the one to be sure about now |
