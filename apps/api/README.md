# API

Spring Boot backend. Needs JDK 25.0.4 or later and a running Docker.

## Run

From the repository root, start PostgreSQL on port 5433. Then start the API on port 8080:

```bash
docker compose up -d --wait
cd apps/api
./mvnw spring-boot:run
```

`curl -s localhost:8080/actuator/health` should report `UP`. `docker compose down` stops the database and keeps its data. To use another database, set `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME` and `SPRING_DATASOURCE_PASSWORD`.

## Test

In `apps/api`:

```bash
./mvnw verify          # tests and formatting check; tests start their own database
./mvnw spotless:apply  # fix formatting
```

The boundary rules are in `ArchitectureRules`, and the deliberately bad classes that prove them are under `src/test/java/archfixtures`.
