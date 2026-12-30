package com.getshitdone;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import com.jayway.jsonpath.JsonPath;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.client.RestClient;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Starts the whole API against a new, empty PostgreSQL. Needs Docker. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@AutoConfigureMockMvc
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

  @Autowired private MockMvc mvc;

  @Test
  void healthIsUp() {
    var health =
        RestClient.create("http://localhost:" + port)
            .get()
            .uri("/actuator/health")
            .retrieve()
            .body(String.class);

    assertThat(health).contains("\"status\":\"UP\"");
  }

  @Test
  void healthIsTheOnlyActuatorEndpoint() throws Exception {
    // /actuator lists every endpoint that is exposed. It needs a login, like any other path.
    var index = mvc.perform(get("/actuator").with(user("sam"))).andReturn().getResponse();
    Map<String, Object> links = JsonPath.read(index.getContentAsString(), "$._links");

    assertThat(links).containsOnlyKeys("self", "health", "health-path");
  }

  @Test
  void migrationsAreRecorded() {
    var versions =
        jdbc.sql("select version from flyway_schema_history where success")
            .query(String.class)
            .list();

    assertThat(versions)
        .containsExactly("001", "002", "003", "004", "005", "006", "007", "008", "009", "010");
  }
}
