# ENV-01A · API skeleton

| | |
|---|---|
| Release | v0.1, wave 0 |
| Status | Verified |
| Lead | Opus 5.6 |
| Implementer | API developer, Sonnet 5.6 |
| Depends on | Nothing |
| Base | `main` after this ticket is merged |
| Paths | `apps/api/**`, `compose.yaml`, `.github/workflows/api.yml` |

## Goal

From a fresh clone, two commands give a running API that has migrated an empty database. A forbidden import fails the build.

Read first: [Architecture](../ARCHITECTURE.md) sections 1, 2 and 7, [ADR 0003](../adr/0003-toolchain-and-repository-layout.md), and "For developers" in [Delivery](../DELIVERY.md).

## Before starting

- `java -version` reports 25.0.4 or later. If not, stop and tell the lead.
- Docker is running.
- Do not stop or reconfigure any database or process you did not start.

## In scope

1. **Project.** Maven wrapper, Java 25, Spring Boot 4.2.1, base package `com.getshitdone`. Dependencies: the Boot starters for Web MVC, Data JPA, Flyway, Actuator and test, the PostgreSQL driver, Flyway's PostgreSQL module (`flyway-database-postgresql`, which the starter omits), Boot's Testcontainers support, the Testcontainers PostgreSQL module, and `com.tngtech.archunit:archunit:1.5.1`. Use Boot's Flyway starter: in Boot 4, `flyway-core` alone does not run migrations.
2. **Database.** `compose.yaml` runs PostgreSQL 18 with a named volume and a health check, published on `127.0.0.1:5433`, not 5432 (ADR 0003, Local ports). Its password is for local use only.
3. **Configuration.** Set `open-in-view=false` and `ddl-auto=validate`. Read the connection from Spring's standard `SPRING_DATASOURCE_*` variables, defaulting to the Compose database on port 5433. Expose only the Actuator health endpoint.
4. **First migration.** `V001__baseline.sql` contains only a comment. It proves that Flyway runs. Tables arrive with the features that own them.
5. **Boundary tests.** Rules 1 to 6 from Architecture section 7.
6. **Clock-rule test.** See below.
7. **Formatting.** Spotless with google-java-format, checked during `verify`.
8. **CI.** On pull requests and pushes to `main` that touch `apps/api/**`, `contracts/**` or the workflow, run `./mvnw verify` on Temurin 25.
9. **`apps/api/README.md`.** How to run and test. Half a page at most.

## Not in scope

Security, users, any table, any business endpoint, `OwnerId`, a Dockerfile, deployment. Create no empty packages for future modules.

## Design notes

**Boundary rules.** Put them as constants in `ArchitectureRules` and test them in `ArchitectureTest`, both in test sources.

- No module exists yet, so production checks match no classes, and ArchUnit fails such a rule by default. Use `allowEmptyShould(true)` on the production checks.
- Give each rule a bad example under a separate test package such as `archfixtures`, and assert `evaluate(...).hasViolation()` is true. These must not allow an empty match.
- Make sure the fixtures are never picked up by Spring or by the production check.
- Rule 5 lists the permitted module arrows explicitly: `onboarding` to `identity`, `preferences` and `calendar`, and `feed` to `calendar`.

**Clock-rule test.** Assert that `ZoneId.of("America/Vancouver")` gives `-07:00` for `2027-01-04T09:00`. The failure message must tell the reader to use JDK 25.0.4 or later.

## Acceptance

| # | Given | When | Then |
|---|---|---|---|
| 1 | A fresh clone and an empty database | The API starts | `/actuator/health` returns `UP`, and `flyway_schema_history` contains version 001 |
| 2 | The API has already run once | It starts again | It starts cleanly and applies nothing |
| 3 | The database is stopped | The API starts | It exits with a clear connection error |
| 4 | A domain class importing Spring | The rule is evaluated | A violation is reported |
| 5 | A controller holding a `JpaRepository` | The rule is evaluated | A violation is reported |
| 6 | One bad example for each remaining rule | Each rule is evaluated | A violation is reported |
| 7 | JDK 25.0.4 or later | The clock-rule test runs | It passes |
| 8 | A badly formatted Java file | `./mvnw verify` runs | The build fails |

Automate 1, 4, 5, 6 and 7. Demonstrate 2, 3 and 8 by hand and include the output.

## Commands

```bash
docker compose up -d --wait
cd apps/api && ./mvnw verify
./mvnw spring-boot:run
curl -s localhost:8080/actuator/health
```

## Return

The report described in [Delivery](../DELIVERY.md), plus the dependency list with resolved versions. Do not commit.
