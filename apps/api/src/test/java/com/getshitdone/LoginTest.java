package com.getshitdone;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.startsWith;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import com.getshitdone.support.Browser;
import com.getshitdone.support.Http;
import com.zaxxer.hikari.HikariDataSource;
import java.text.Normalizer;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/** Acceptance cases 1, 4 and 5 of docs/tickets/ID-03A.md, and the rules of checking a password. */
class LoginTest extends IntegrationTest {

  private static final String KIM = "kim@example.com";
  private static final String KIM_PASSWORD = "nine sleepy badgers";
  private static final String WRONG = "not the right password";

  @Autowired private HikariDataSource dataSource;

  @BeforeEach
  void sam() {
    register(EMAIL, PASSWORD, "Sam");
  }

  /** Acceptance 1. */
  @Test
  void loginNormalizesTheAddressAndTheSessionWorks() {
    var browser = new Browser(http);

    var reply = browser.logIn("  SAM@example.com ", PASSWORD);

    assertThat(reply.status()).isEqualTo(200);
    assertThat(reply.header("Content-Type")).isEqualTo("application/json");
    Map<String, Object> body = reply.read("$");
    assertThat(body).containsOnlyKeys("id", "email", "displayName");
    assertThat(body).containsEntry("email", EMAIL).containsEntry("displayName", "Sam");

    var me = browser.get(ME);
    assertThat(me.status()).isEqualTo(200);
    assertThat(me.<Map<String, Object>>read("$")).isEqualTo(body);
  }

  /** Acceptance 4. */
  @Test
  void unknownAddressAndWrongPasswordLookTheSameAndBothCheckAPassword() {
    var wrong = new Browser(http).logIn(EMAIL, WRONG);
    var unknown = new Browser(http).logIn("nobody@example.com", WRONG);

    assertProblem(wrong, 401, "BAD_CREDENTIALS");
    assertProblem(unknown, 401, "BAD_CREDENTIALS");
    assertThat(wrong.<String>read("$.title")).isEqualTo("The email or password is wrong");
    assertThat(withoutRequestId(unknown)).isEqualTo(withoutRequestId(wrong));
    assertThat(unknown.response().headers().map().keySet())
        .isEqualTo(wrong.response().headers().map().keySet());
    // Once against Sam's hash, and once against the stand-in, which must be as slow.
    var sams = jdbc.sql("select password_hash from users").query(String.class).single();
    verify(hasher).matches(eq(WRONG), eq(sams));
    verify(hasher, times(2)).matches(eq(WRONG), startsWith("{bcrypt}$2a$10$"));
    assertThat(count("spring_session")).isZero();
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "{\"email\":\"not an address\",\"password\":\"seven quiet otters\"}",
        "{\"email\":\"\",\"password\":\"seven quiet otters\"}",
        "{\"password\":\"seven quiet otters\"}",
        "{\"email\":\"sam@example.com\"}",
        "{\"email\":\"sam@example.com\",\"password\":\"\"}",
        // Shorter and longer than a password may be: the length rules are not applied here.
        "{\"email\":\"sam@example.com\",\"password\":\"short\"}",
        "{\"email\":\"sam@example.com\",\"password\":\"seven quiet otters seven quiet otters seven"
            + " quiet otters seven quiet otters seven quiet otters\"}",
        "{}"
      })
  void anythingThatDoesNotMatchIsBadCredentialsAndNeverAFieldError(String body) {
    var reply = http.post(LOGIN, body);

    assertProblem(reply, 401, "BAD_CREDENTIALS");
    assertThat(reply.<Object>read("$.fieldErrors")).asList().isEmpty();
  }

  @Test
  void aPasswordTypedInAnotherUnicodeFormStillMatches() {
    var composed = "crème brûlée at noon";
    var decomposed = Normalizer.normalize(composed, Normalizer.Form.NFD);
    assertThat(decomposed).isNotEqualTo(composed);
    register(KIM, composed, "Kim");

    assertThat(new Browser(http).logIn(KIM, decomposed).status()).isEqualTo(200);
    assertThat(new Browser(http).logIn(KIM, composed).status()).isEqualTo(200);
  }

  @Test
  void noTransactionOrConnectionIsHeldWhileThePasswordIsChecked() {
    var inTransaction = new ArrayList<Boolean>();
    var connectionsInUse = new ArrayList<Integer>();
    doAnswer(
            call -> {
              inTransaction.add(TransactionSynchronizationManager.isActualTransactionActive());
              connectionsInUse.add(dataSource.getHikariPoolMXBean().getActiveConnections());
              return call.callRealMethod();
            })
        .when(hasher)
        .matches(anyString(), anyString());

    assertThat(new Browser(http).logIn(EMAIL, PASSWORD).status()).isEqualTo(200);

    assertThat(inTransaction).containsExactly(false);
    assertThat(connectionsInUse).containsExactly(0);
  }

  /** Acceptance 5. */
  @Test
  void tenFailuresBlockAnAddressForFifteenMinutes() {
    register(KIM, KIM_PASSWORD, "Kim");
    clock.freeze();
    for (var i = 0; i < 10; i++) {
      assertProblem(new Browser(http).logIn(EMAIL, WRONG), 401, "BAD_CREDENTIALS");
    }

    var refused = new Browser(http).logIn(EMAIL, PASSWORD);

    assertProblem(refused, 429, "TOO_MANY_ATTEMPTS");
    assertThat(refused.<String>read("$.title")).isEqualTo("Too many attempts. Try again later");
    assertThat(refused.header("Retry-After")).isEqualTo("900");
    assertThat(refused.cookies()).noneMatch(c -> c.startsWith("__Host-session"));
    // The same address however it is typed, and only that address.
    assertProblem(new Browser(http).logIn(" Sam@Example.com ", PASSWORD), 429, "TOO_MANY_ATTEMPTS");
    assertThat(new Browser(http).logIn(KIM, KIM_PASSWORD).status()).isEqualTo(200);

    // Being refused does not count, so trying again does not push the end away.
    clock.advance(Duration.ofMinutes(14));
    var later = new Browser(http).logIn(EMAIL, PASSWORD);
    assertThat(later.header("Retry-After")).isEqualTo("60");

    clock.advance(Duration.ofMinutes(1));
    assertThat(new Browser(http).logIn(EMAIL, PASSWORD).status()).isEqualTo(200);
  }

  @Test
  void anUnknownAddressIsLimitedTheSameWay() {
    for (var i = 0; i < 10; i++) {
      assertProblem(new Browser(http).logIn("nobody@example.com", WRONG), 401, "BAD_CREDENTIALS");
    }

    assertProblem(new Browser(http).logIn("nobody@example.com", WRONG), 429, "TOO_MANY_ATTEMPTS");
  }

  @Test
  void successClearsTheCount() {
    for (var round = 0; round < 2; round++) {
      for (var i = 0; i < 9; i++) {
        assertProblem(new Browser(http).logIn(EMAIL, WRONG), 401, "BAD_CREDENTIALS");
      }
      assertThat(new Browser(http).logIn(EMAIL, PASSWORD).status()).isEqualTo(200);
    }
  }

  @Test
  void simultaneousGuessesCannotGetPastTheLimit() throws InterruptedException {
    var guesses = 30;
    var checked = new AtomicInteger();
    var refused = new CountDownLatch(guesses - 10);
    // Holds every password check open until the other requests have been answered. If the limit
    // were checked first and counted afterwards, all of them would end up in here.
    doAnswer(
            call -> {
              checked.incrementAndGet();
              refused.await(5, TimeUnit.SECONDS);
              return call.callRealMethod();
            })
        .when(hasher)
        .matches(anyString(), anyString());
    var headers = http.csrfHeaders();

    var replies = new ArrayList<CompletableFuture<Http.Reply>>();
    for (var i = 0; i < guesses; i++) {
      var reply = http.postAsync(LOGIN, headers, Http.login(EMAIL, WRONG));
      replies.add(
          reply.whenComplete((done, e) -> {
            if (done != null && done.status() == 429) {
              refused.countDown();
            }
          }));
    }

    var statuses = replies.stream().map(reply -> reply.join().status()).toList();
    assertThat(checked.get()).isEqualTo(10);
    assertThat(statuses).filteredOn(status -> status == 401).hasSize(10);
    assertThat(statuses).filteredOn(status -> status == 429).hasSize(guesses - 10);
    verify(hasher, times(10)).matches(any(), any());
  }

  @Test
  void loginNeedsTheCsrfHeaderAndJson() {
    var body = Http.login(EMAIL, PASSWORD);
    assertProblem(
        http.send("POST", LOGIN, Map.of("Content-Type", "application/json"), body),
        403,
        "CSRF_INVALID");

    var form = new java.util.LinkedHashMap<>(http.csrfHeaders());
    form.put("Content-Type", "text/plain");
    assertProblem(http.send("POST", LOGIN, form, body), 400, "MALFORMED_REQUEST");

    var wantsXml = new java.util.LinkedHashMap<>(http.csrfHeaders());
    wantsXml.put("Accept", "application/xml");
    assertProblem(http.send("POST", LOGIN, wantsXml, body), 400, "MALFORMED_REQUEST");

    assertThat(count("spring_session")).isZero();
  }

  private static Map<String, Object> withoutRequestId(Http.Reply reply) {
    Map<String, Object> body = reply.read("$");
    body.remove("requestId");
    return body;
  }
}
