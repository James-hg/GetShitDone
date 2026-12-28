# API

Spring Boot backend. Needs JDK 25.0.4 or later and a running Docker.

## Run

From the repository root, start PostgreSQL on port 5433. Then start the API on port 8080:

```bash
docker compose up -d --wait
cd apps/api
./mvnw spring-boot:run
```

`curl -s localhost:8080/actuator/health` should report `UP`. `docker compose down` stops the database and keeps its data.

## Invite someone

With the database running and migrated (start the API once), in `apps/api`:

```bash
./mvnw -q spring-boot:run -Dspring-boot.run.arguments="invite sam@example.com"
```

It prints a link that works once, for that address, for 7 days. Inviting the address again replaces the link.

## Settings

`spring-boot:run` turns on the `local` profile, which holds the settings for the Compose database, listens only on `127.0.0.1` and uses cookies that work over plain `http`.

Without that profile nothing is assumed: cookies are `Secure`, and startup stops unless these are set. Run another way, such as from the packaged jar, supply them:

| Variable | Value |
|---|---|
| `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD` | The database |
| `APP_WEB_ORIGIN` | Where invitation links point. Only the invite command needs it |

To invite against another database, set all four and add `-Dspring-boot.run.profiles=production`, so that the `local` profile stays off. The command never migrates the database.

## Test

In `apps/api`:

```bash
./mvnw verify          # tests and formatting check; tests start their own database
./mvnw spotless:apply  # fix formatting
```

The boundary rules are in `ArchitectureRules`, and the deliberately bad classes that prove them are under `src/test/java/archfixtures`.
