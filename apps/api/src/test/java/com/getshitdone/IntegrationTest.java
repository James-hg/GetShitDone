package com.getshitdone;

import static org.assertj.core.api.Assertions.assertThat;

import com.getshitdone.identity.application.InvitationService;
import com.getshitdone.identity.application.PasswordHasher;
import com.getshitdone.identity.domain.EmailAddress;
import com.getshitdone.support.Database;
import com.getshitdone.support.Http;
import com.getshitdone.support.TestOnlyBeans;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

/**
 * The whole API on PostgreSQL, with no profile: the settings a deployment gets. All subclasses
 * share one application, and each test starts with empty tables.
 */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@AutoConfigureMockMvc
@Import(TestOnlyBeans.class)
abstract class IntegrationTest {

  static final String EMAIL = "sam@example.com";
  static final String PASSWORD = "seven quiet otters";
  static final String REGISTER = "/api/v1/auth/register";

  @DynamicPropertySource
  static void settings(DynamicPropertyRegistry properties) {
    Database.register(properties);
    // A deployment sets this only where the invite command runs.
    properties.add("app.web-origin", () -> "http://localhost:4310");
  }

  /** The real hasher, watched. */
  @MockitoSpyBean PasswordHasher hasher;

  @Autowired JdbcClient jdbc;
  @Autowired InvitationService invitations;

  @LocalServerPort int port;

  Http http;

  @BeforeEach
  void startClean() {
    http = new Http(port, "__Host-csrf");
    jdbc.sql("truncate users, allowed_accounts cascade").update();
  }

  String invite(String email) {
    return invitations.invite(EmailAddress.of(email)).value();
  }

  long count(String table) {
    return jdbc.sql("select count(*) from " + table).query(Long.class).single();
  }

  boolean invitationIsUnused(String email) {
    return jdbc.sql("select used_at is null from allowed_accounts where email = ?")
        .param(email)
        .query(Boolean.class)
        .single();
  }

  static void assertProblem(Http.Reply reply, int status, String code) {
    assertThat(reply.status()).isEqualTo(status);
    assertThat(reply.header("Content-Type")).isEqualTo("application/problem+json");
    assertThat(reply.<Integer>read("$.status")).isEqualTo(status);
    assertThat(reply.code()).isEqualTo(code);
    assertThat(reply.<String>read("$.title")).isNotBlank();
    assertThat(reply.<String>read("$.requestId")).isEqualTo(reply.header("X-Request-Id"));
  }

  static boolean matches(String password, String storedHash) {
    assertThat(storedHash).startsWith("{bcrypt}$2a$10$");
    return new BCryptPasswordEncoder().matches(password, storedHash.substring("{bcrypt}".length()));
  }
}
