package com.getshitdone;

import static org.assertj.core.api.Assertions.assertThat;

import com.jayway.jsonpath.JsonPath;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.client.RestClient;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Starts the whole API against a new, empty PostgreSQL. Needs Docker. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
class ApiStartupTest {

  @TestConfiguration(proxyBeanMethods = false)
  static class EmptyDatabase {

    /** {@code @ServiceConnection} points the datasource at this container. */
    @Bean
    @ServiceConnection
    PostgreSQLContainer postgres() {
      // The same image as compose.yaml.
      return new PostgreSQLContainer("postgres:18");
    }
  }

  @LocalServerPort private int port;

  @Autowired private JdbcClient jdbc;

  @Test
  void healthIsUp() {
    assertThat(get("/actuator/health")).contains("\"status\":\"UP\"");
  }

  @Test
  void healthIsTheOnlyActuatorEndpoint() {
    // /actuator lists every endpoint that is exposed.
    Map<String, Object> links = JsonPath.read(get("/actuator"), "$._links");

    assertThat(links).containsOnlyKeys("self", "health", "health-path");
  }

  @Test
  void baselineMigrationIsRecorded() {
    var versions =
        jdbc.sql("select version from flyway_schema_history where success")
            .query(String.class)
            .list();

    assertThat(versions).containsExactly("001");
  }

  private String get(String path) {
    return RestClient.create("http://localhost:" + port)
        .get()
        .uri(path)
        .retrieve()
        .body(String.class);
  }
}
