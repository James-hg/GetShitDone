package com.getshitdone;

import static org.assertj.core.api.Assertions.assertThat;

import com.getshitdone.support.Browser;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.ObjectInputStream;
import java.io.ObjectStreamClass;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ClassPathResource;
import org.springframework.session.SessionRepository;
import org.springframework.test.util.ReflectionTestUtils;

/** Acceptance cases 2, 6 to 11 of docs/tickets/ID-03A.md. */
class SessionTest extends IntegrationTest {

  private static final String SESSION = "__Host-session";
  private static final String CSRF = "__Host-csrf";

  @Autowired private SessionRepository<?> sessions;

  @BeforeEach
  void sam() {
    register(EMAIL, PASSWORD, "Sam");
  }

  /** Acceptance 2. */
  @Test
  void loggingInAgainGivesANewSessionIdAndEndsTheOldOne() {
    var browser = loggedIn(EMAIL, PASSWORD);
    var before = browser.cookie(SESSION);

    assertThat(browser.logIn(EMAIL, PASSWORD).status()).isEqualTo(200);

    assertThat(browser.cookie(SESSION)).isNotBlank().isNotEqualTo(before);
    assertThat(browser.get(ME).status()).isEqualTo(200);
    assertProblem(withSession(before).get(ME), 401, "UNAUTHENTICATED");
    assertThat(count("spring_session")).isOne();
  }

  @Test
  void aSessionIdThatArrivedWithTheLoginIsNotTaken() {
    var planted = encode(UUID.randomUUID().toString());
    var browser = withSession(planted);

    assertThat(browser.logIn(EMAIL, PASSWORD).status()).isEqualTo(200);

    assertThat(browser.cookie(SESSION)).isNotBlank().isNotEqualTo(planted);
    assertProblem(withSession(planted).get(ME), 401, "UNAUTHENTICATED");
  }

  @Test
  void loggingInAsSomeoneElseCarriesNothingOver() {
    register("kim@example.com", "nine sleepy badgers", "Kim");
    var browser = loggedIn(EMAIL, PASSWORD);
    var sams = browser.cookie(SESSION);

    assertThat(browser.logIn("kim@example.com", "nine sleepy badgers").status()).isEqualTo(200);

    assertThat(browser.get(ME).<String>read("$.displayName")).isEqualTo("Kim");
    assertProblem(withSession(sams).get(ME), 401, "UNAUTHENTICATED");
    assertThat(count("spring_session")).isOne();
  }

  @Test
  void theNinetyDaysStartAgainAtANewLogin() {
    var browser = loggedIn(EMAIL, PASSWORD);
    // As if the first login had been 89 days ago.
    var age = Duration.ofDays(89).toMillis();
    jdbc.sql("update spring_session set creation_time = creation_time - ?").param(age).update();

    assertThat(browser.logIn(EMAIL, PASSWORD).status()).isEqualTo(200);
    clock.advance(Duration.ofDays(2));

    assertThat(browser.get(ME).status()).isEqualTo(200);
  }

  /** Acceptance 6. */
  @Test
  void aSessionUnusedForThirtyDaysIsRefused() {
    var browser = loggedIn(EMAIL, PASSWORD);
    assertThat(storedSeconds("max_inactive_interval")).isEqualTo(Duration.ofDays(30).toSeconds());

    // Spring Session reads the system clock, so the stored times are moved back instead.
    leaveUnusedFor(Duration.ofDays(29));
    assertThat(browser.get(ME).status()).isEqualTo(200);

    leaveUnusedFor(Duration.ofDays(30));
    assertProblem(browser.get(ME), 401, "UNAUTHENTICATED");
  }

  /** Acceptance 7. */
  @Test
  void aSessionUsedDailyStillEndsAfterNinetyDays() {
    var browser = loggedIn(EMAIL, PASSWORD);
    for (var day = 1; day <= 89; day++) {
      clock.advance(Duration.ofDays(1));
      assertThat(browser.get(ME).status()).as("day %d", day).isEqualTo(200);
    }

    clock.advance(Duration.ofDays(2));

    var reply = browser.get(ME);
    assertProblem(reply, 401, "UNAUTHENTICATED");
    assertThat(reply.cookies())
        .anyMatch(c -> c.startsWith(SESSION + "=;") && c.contains("Max-Age=0"));
    assertThat(count("spring_session")).isZero();
  }

  @Test
  void anExpiredSessionDoesNotStopANewLogin() {
    var browser = loggedIn(EMAIL, PASSWORD);
    var old = browser.cookie(SESSION);
    clock.advance(Duration.ofDays(91));

    assertThat(browser.logIn(EMAIL, PASSWORD).status()).isEqualTo(200);

    // The new session was created by the real clock, so put that back before using it.
    clock.reset();
    assertThat(browser.cookie(SESSION)).isNotBlank().isNotEqualTo(old);
    assertThat(browser.get(ME).status()).isEqualTo(200);
  }

  /** Acceptance 8. */
  @Test
  void logoutEndsTheSessionAndClearsTheCookie() {
    var browser = loggedIn(EMAIL, PASSWORD);
    var old = browser.cookie(SESSION);

    var reply = browser.logOut();

    assertThat(reply.status()).isEqualTo(204);
    assertThat(reply.body()).isEmpty();
    var cleared =
        reply.cookies().stream().filter(c -> c.startsWith(SESSION + "=")).findFirst().orElseThrow();
    assertThat(cleared).startsWith(SESSION + "=;").contains("Max-Age=0", "Path=/", "Secure");
    assertProblem(withSession(old).get(ME), 401, "UNAUTHENTICATED");
    assertThat(count("spring_session")).isZero();
    assertThat(count("spring_session_attributes")).isZero();
    assertProblem(browser.logOut(), 401, "UNAUTHENTICATED");
  }

  @Test
  void logoutEndsOnlyThisSession() {
    var laptop = loggedIn(EMAIL, PASSWORD);
    var phone = loggedIn(EMAIL, PASSWORD);

    assertThat(laptop.logOut().status()).isEqualTo(204);

    assertThat(phone.get(ME).status()).isEqualTo(200);
  }

  /** Acceptance 9. */
  @Test
  void theCsrfTokenFromBeforeLoginIsRefusedAfterIt() {
    var browser = new Browser(http);
    browser.get(ME);
    var before = browser.csrfToken();

    var login = browser.logIn(EMAIL, PASSWORD);

    assertThat(login.cookies()).filteredOn(c -> c.startsWith(CSRF + "=")).hasSize(1);
    assertThat(browser.csrfToken()).isNotBlank().isNotEqualTo(before);
    // The browser now holds the new cookie, so a header with the old value no longer matches it.
    var stale = browser.headers();
    stale.put("X-XSRF-TOKEN", before);
    assertProblem(http.send("POST", LOGOUT, stale, null), 403, "CSRF_INVALID");
    assertThat(browser.logOut().status()).isEqualTo(204);
  }

  /** Acceptance 10. These tests run without the local profile. */
  @Test
  void sessionCookieIsLockedDownWithoutTheLocalProfile() {
    var reply = new Browser(http).logIn(EMAIL, PASSWORD);

    var cookies = reply.cookies().stream().filter(c -> c.startsWith(SESSION + "=")).toList();
    assertThat(cookies).hasSize(1);
    var attributes = List.of(cookies.getFirst().split("; "));
    assertThat(attributes.getFirst()).matches(SESSION + "=[A-Za-z0-9+/=]+");
    assertThat(attributes)
        .contains("Secure", "HttpOnly", "SameSite=Lax", "Path=/", "Max-Age=7776000");
    assertThat(cookies.getFirst()).doesNotContainIgnoringCase("Domain");
  }

  /** Acceptance 11. */
  @Test
  void theStoredSessionHoldsOnlySpringsAndTheJdksTypesAndTheAccountId() {
    loggedIn(EMAIL, PASSWORD);
    var accountId = jdbc.sql("select id::text from users").query(String.class).single();
    var hash = jdbc.sql("select password_hash from users").query(String.class).single();

    assertThat(jdbc.sql("select principal_name from spring_session").query(String.class).single())
        .isEqualTo(accountId);
    assertThat(
            jdbc.sql("select attribute_name from spring_session_attributes")
                .query(String.class)
                .list())
        .containsExactly("SPRING_SECURITY_CONTEXT");
    var bytes =
        jdbc.sql("select attribute_bytes from spring_session_attributes")
            .query((row, index) -> row.getBytes(1))
            .single();

    assertThat(classesIn(bytes))
        .isNotEmpty()
        .allMatch(name -> name.startsWith("java.") || name.startsWith("org.springframework."));
    assertThat(new String(bytes, StandardCharsets.ISO_8859_1))
        .contains(accountId)
        .doesNotContain("getshitdone", EMAIL, hash, "{bcrypt}", PASSWORD);
  }

  @Test
  void expiredSessionsAreCleanedUpHourly() {
    assertThat(ReflectionTestUtils.getField(sessions, "cleanupCron")).isEqualTo("0 0 * * * *");
  }

  @Test
  void theMigrationIsSpringSessionsOwnScript() throws IOException {
    var ours = new ClassPathResource("db/migration/V004__sessions.sql");
    var springs = new ClassPathResource("org/springframework/session/jdbc/schema-postgresql.sql");

    assertThat(ours.getContentAsByteArray()).isEqualTo(springs.getContentAsByteArray());
  }

  private Browser withSession(String value) {
    var browser = new Browser(http);
    browser.setCookie(SESSION, value);
    return browser;
  }

  private static String encode(String sessionId) {
    return Base64.getEncoder().encodeToString(sessionId.getBytes(StandardCharsets.UTF_8));
  }

  private long storedSeconds(String column) {
    return jdbc.sql("select " + column + " from spring_session").query(Long.class).single();
  }

  private void leaveUnusedFor(Duration time) {
    var now = System.currentTimeMillis();
    jdbc.sql("update spring_session set last_access_time = ?, expiry_time = ?")
        .param(now - time.toMillis())
        .param(now - time.toMillis() + Duration.ofDays(30).toMillis())
        .update();
  }

  /** The name of every class that reading these bytes would load. */
  private static List<String> classesIn(byte[] serialized) {
    var names = new ArrayList<String>();
    try (var stream =
        new ObjectInputStream(new ByteArrayInputStream(serialized)) {
          @Override
          protected Class<?> resolveClass(ObjectStreamClass type)
              throws IOException, ClassNotFoundException {
            names.add(type.getName());
            return super.resolveClass(type);
          }
        }) {
      stream.readObject();
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    } catch (ClassNotFoundException e) {
      throw new IllegalStateException(e);
    }
    return names;
  }
}
