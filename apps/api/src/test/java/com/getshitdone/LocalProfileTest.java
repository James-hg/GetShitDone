package com.getshitdone;

import static org.assertj.core.api.Assertions.assertThat;

import com.getshitdone.support.Database;
import com.getshitdone.support.Http;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.core.env.Environment;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/** The settings for a developer's computer, with the test's database in place of Compose's. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@ActiveProfiles("local")
class LocalProfileTest {

  @DynamicPropertySource
  static void database(DynamicPropertyRegistry properties) {
    Database.register(properties);
  }

  @LocalServerPort private int port;

  @Autowired private Environment environment;

  @Test
  void cookiesArePlainAndNotSecure() {
    var cookie = new Http(port, "csrf").get("/api/v1/me").cookies().getFirst();

    assertThat(cookie).startsWith("csrf=").contains("Path=/", "SameSite=Lax");
    assertThat(cookie).doesNotContain("Secure");
  }

  @Test
  void listensOnlyToThisComputerAndKnowsTheWebApp() {
    assertThat(environment.getProperty("server.address")).isEqualTo("127.0.0.1");
    assertThat(environment.getProperty("app.web-origin")).isEqualTo("http://localhost:4310");
  }
}
