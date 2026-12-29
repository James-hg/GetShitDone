package com.getshitdone;

import static org.assertj.core.api.Assertions.assertThat;

import com.getshitdone.identity.application.InvitationService;
import com.getshitdone.identity.application.PasswordHasher;
import com.getshitdone.identity.application.SignInAttempts;
import com.getshitdone.identity.domain.EmailAddress;
import com.getshitdone.support.Browser;
import com.getshitdone.support.Database;
import com.getshitdone.support.Http;
import com.getshitdone.support.MutableClock;
import com.getshitdone.support.TestOnlyBeans;
import java.util.List;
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
  static final String LOGIN = "/api/v1/auth/login";
  static final String LOGOUT = "/api/v1/auth/logout";
  static final String ME = "/api/v1/me";

  /** Every address that a test logs in with. Their failed attempts are forgotten between tests. */
  static final List<String> LOGIN_ADDRESSES =
      List.of(EMAIL, "kim@example.com", "nobody@example.com");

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
  @Autowired SignInAttempts attempts;
  @Autowired MutableClock clock;

  @LocalServerPort int port;

  Http http;

  @BeforeEach
  void startClean() {
    http = new Http(port, "__Host-csrf");
    clock.reset();
    LOGIN_ADDRESSES.forEach(email -> attempts.succeeded(EmailAddress.of(email)));
    jdbc.sql("truncate users, allowed_accounts, spring_session cascade").update();
  }

  /** Registers an account through the API. */
  void register(String email, String password, String name) {
    assertThat(http.register(email, invite(email), password, name).status()).isEqualTo(201);
  }

  /** A browser in which the account is logged in. */
  Browser loggedIn(String email, String password) {
    var browser = new Browser(http);
    assertThat(browser.logIn(email, password).status()).isEqualTo(200);
    return browser;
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
