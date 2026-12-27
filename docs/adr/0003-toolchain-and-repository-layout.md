# ADR 0003: Toolchain and repository layout

**Status:** adopted by the technical lead, open to challenge · 23 December 2026 · Ticket ARCH-03 · Decided by Opus 5.6

Astra 6.3 has not reviewed this. Versions were read from Maven Central, npm, nodejs.org and the OpenJDK source on 23 December 2026.

## Layout

```text
apps/api/                 Spring Boot backend
apps/web/                 Next.js frontend
contracts/openapi.yaml    HTTP contract, added with ID-01
compose.yaml              local PostgreSQL
.github/workflows/        api.yml and web.yml, one per app
docs/
```

Each app builds alone with its own tool. There is no root build and no workspace manager, because the apps share one file, the contract. This also keeps the two developers in separate folders.

## Versions

| Tool | Choice | Why |
|---|---|---|
| Java | **25, update 25.0.4 or later** | Newest long-term support release. 25.0.4 is the first update with the 2026 British Columbia clock change |
| Spring Boot | 4.2.1 | Current stable release |
| Build | Maven, through its wrapper | See below |
| PostgreSQL | 18 | Matches James's local client. Avoid features that only 18 has until OPS-01 confirms the free hosting plan offers it |
| Database tests | Testcontainers, version set by Spring Boot | Tests run on real PostgreSQL, not a substitute with different rules |
| Boundary tests | ArchUnit 1.5.1 | ADR 0001 |
| Node | 24 | Long-term support. 26 has only recently become LTS, so tools and hosts may lag |
| Next.js and React | 16.5.3 and 19 | Current stable releases |
| **TypeScript** | **5.9.3, not the newest** | `openapi-typescript` accepts only version 5, and `typescript-eslint` accepts nothing from 6.1 up. npm would install 7.1.2 by default |
| Web tests | Vitest and Playwright | Playwright also runs WebKit, the engine behind iPhone browsers |
| Packages | npm | Included with Node. One app does not need more |
| ESLint | 9, although it is no longer supported | The plugins inside Next.js 16.5.3's lint configuration do not accept version 10. Revisit at the next Next.js upgrade |
| Formatting | Spotless for Java, Prettier for web | Reviews then show only real changes |

The Java base package is `com.getshitdone`.

## Maven or Gradle

| | Maven | Gradle |
|---|---|---|
| Reading it | A fixed, declarative structure | A program that can do anything |
| Speed | Slower | Faster on large builds |
| Fit here | One backend app with no custom build steps | Its flexibility would go unused |

Maven wins on being easy to explain. Changing later means rewriting one file.

## Local ports

| Service | Port | Why not the default |
|---|---|---|
| Web | 4310 | 3000 and 3100 are both used by other projects on James's Mac |
| API | 8080 | Default |
| PostgreSQL | 5433 | A PostgreSQL installed on the machine uses 5432. Sharing that number could connect the API to the wrong database |

## Settings that matter

- `spring.jpa.open-in-view=false`. Spring's default keeps the database session open while the response is written, which would let a controller run queries outside the transaction.
- `spring.jpa.hibernate.ddl-auto=validate`. Flyway alone changes the schema. Hibernate only checks that it matches.

## Consequences

- James's Mac needs JDK 25.0.4 or later. The installed 25.0.1 and 24.0.2 both carry the old clock rules.
- Docker must be running for the backend tests.
- Upgrades are deliberate and get their own ticket.
