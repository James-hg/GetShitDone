package com.getshitdone;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import com.getshitdone.support.Http;
import com.jayway.jsonpath.JsonPath;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Connection;
import java.sql.SQLException;
import java.text.Normalizer;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** Acceptance cases 1 to 7 and 16 of docs/tickets/ID-01A.md. */
class RegistrationTest extends IntegrationTest {

  @Autowired private DataSource dataSource;

  /** Acceptance 1. */
  @Test
  void invitedPersonGetsAnAccountAndAnOnboardingRow() {
    var token = invite(EMAIL);

    var reply = http.register(EMAIL, token, PASSWORD, "Sam");

    assertThat(reply.status()).isEqualTo(201);
    assertThat(reply.header("Location")).isEqualTo("/api/v1/me");
    assertThat(reply.header("Content-Type")).isEqualTo("application/json");
    assertThat(reply.header("X-Request-Id")).isNotBlank();
    Map<String, Object> body = reply.read("$");
    assertThat(body).containsOnlyKeys("id", "email", "displayName");
    assertThat(body).containsEntry("email", EMAIL).containsEntry("displayName", "Sam");

    var user = jdbc.sql("select * from users").query().singleRow();
    assertThat(user.get("id")).isEqualTo(UUID.fromString((String) body.get("id")));
    assertThat(matches(PASSWORD, (String) user.get("password_hash"))).isTrue();
    assertThat(
            jdbc.sql("select owner_id, completed_at from onboarding_progress").query().singleRow())
        .containsEntry("owner_id", user.get("id"))
        .containsEntry("completed_at", null);
    assertThat(invitationIsUnused(EMAIL)).isFalse();
  }

  @Test
  void whatIsStoredIsNormalized() {
    var token = invite("  Sam@Example.COM ");
    var composed = "crème brûlée at noon";
    var decomposed = Normalizer.normalize(composed, Normalizer.Form.NFD);
    assertThat(decomposed).isNotEqualTo(composed);

    var reply = http.register(" SAM@example.com  ", token, decomposed, "  Sam  ");

    assertThat(reply.status()).isEqualTo(201);
    assertThat(reply.<String>read("$.email")).isEqualTo(EMAIL);
    assertThat(reply.<String>read("$.displayName")).isEqualTo("Sam");
    var hash = jdbc.sql("select password_hash from users").query(String.class).single();
    assertThat(matches(composed, hash)).isTrue();
  }

  @Test
  void onlyTheDigestOfATokenIsStoredAndItLastsSevenDays() throws NoSuchAlgorithmException {
    var token = invite(EMAIL);

    var row =
        jdbc.sql(
                "select token_digest, expires_at - created_at = interval '7 days' as week"
                    + " from allowed_accounts")
            .query()
            .singleRow();

    assertThat((byte[]) row.get("token_digest"))
        .isEqualTo(MessageDigest.getInstance("SHA-256").digest(token.getBytes()));
    assertThat(row.get("week")).isEqualTo(true);
  }

  /** Acceptance 2. */
  @Test
  void invitationWorksOnlyOnce() {
    var token = invite(EMAIL);
    assertThat(http.register(EMAIL, token, PASSWORD, "Sam").status()).isEqualTo(201);

    var second = http.register(EMAIL, token, PASSWORD, "Sam");

    assertProblem(second, 422, "INVITATION_INVALID");
    assertThat(second.<List<Object>>read("$.fieldErrors")).isEmpty();
    assertThat(count("users")).isEqualTo(1);
  }

  /** Acceptance 3. */
  @Test
  void twoRegistrationsAtTheSameMomentMakeOneAccount() throws Exception {
    var token = invite(EMAIL);
    var body = Http.registration(EMAIL, token, PASSWORD, "Sam");
    var headers = http.csrfHeaders();

    java.util.concurrent.CompletableFuture<Http.Reply> first;
    java.util.concurrent.CompletableFuture<Http.Reply> second;
    try (Connection holder = dataSource.getConnection()) {
      // Holds the invitation's row, so that both requests are claiming it at once.
      holder.setAutoCommit(false);
      try (var lock = holder.createStatement()) {
        lock.executeQuery("select * from allowed_accounts for update").close();
      }
      first = http.postAsync(REGISTER, headers, body);
      second = http.postAsync(REGISTER, headers, body);
      waitUntilBothAreBlocked();
      holder.commit();
    }

    assertThat(List.of(first.get().status(), second.get().status()))
        .containsExactlyInAnyOrder(201, 422);
    assertThat(count("users")).isEqualTo(1);
    assertThat(count("onboarding_progress")).isEqualTo(1);
    // The one that lost was turned away by the claim, before any slow work.
    verify(hasher, times(1)).hash(any());
  }

  /** Acceptance 4. */
  @Test
  void failureAfterTheAccountIsInsertedUndoesEverything() throws SQLException {
    var token = invite(EMAIL);
    jdbc.sql(
            "create function refuse_progress() returns trigger language plpgsql as"
                + " $$ begin raise exception 'refused by the test'; end $$")
        .update();
    jdbc.sql(
            "create trigger refuse_progress before insert on onboarding_progress"
                + " for each row execute function refuse_progress()")
        .update();
    try {
      var reply = http.register(EMAIL, token, PASSWORD, "Sam");

      assertProblem(reply, 500, "INTERNAL");
      assertThat(count("users")).isZero();
      assertThat(invitationIsUnused(EMAIL)).isTrue();
    } finally {
      jdbc.sql("drop function refuse_progress() cascade").update();
    }

    assertThat(http.register(EMAIL, token, PASSWORD, "Sam").status()).isEqualTo(201);
  }

  /** Acceptance 5. */
  @Test
  void everyInvitationProblemLooksTheSame() {
    invite(EMAIL);
    var unknownToken = http.register(EMAIL, "never-issued", PASSWORD, "Sam");

    var expiredToken = invite("late@example.com");
    jdbc.sql(
            "update allowed_accounts set expires_at = now() - interval '1 second'"
                + " where email = 'late@example.com'")
        .update();
    var expired = http.register("late@example.com", expiredToken, PASSWORD, "Sam");

    var someoneElses =
        http.register("other@example.com", invite("third@example.com"), PASSWORD, "Sam");

    // An invitation can outlive the check in "invite", so the insert itself must refuse.
    var takenToken = invite("taken@example.com");
    jdbc.sql(
            "insert into users (id, email, password_hash, display_name, created_at)"
                + " values (gen_random_uuid(), 'taken@example.com', 'none', 'Taken', now())")
        .update();
    var taken = http.register("taken@example.com", takenToken, PASSWORD, "Sam");

    var replies = List.of(unknownToken, expired, someoneElses, taken);
    replies.forEach(reply -> assertProblem(reply, 422, "INVITATION_INVALID"));
    assertThat(replies)
        .extracting(Http.Reply::status, Http.Reply::code, reply -> reply.<String>read("$.title"))
        .containsOnly(tuple(422, "INVITATION_INVALID", "This invitation cannot be used"));
    replies.forEach(reply -> assertThat(reply.<List<Object>>read("$.fieldErrors")).isEmpty());
    assertThat(count("users")).isEqualTo(1);
    assertThat(invitationIsUnused("taken@example.com")).isTrue();
  }

  /** Acceptance 6. */
  @Test
  void invalidTokenNeverReachesTheHasher() {
    invite(EMAIL);

    var reply = http.register(EMAIL, "never-issued", PASSWORD, "Sam");

    assertProblem(reply, 422, "INVITATION_INVALID");
    verify(hasher, never()).hash(any());
  }

  /** Acceptance 7. */
  @Test
  void everyFieldProblemIsReportedAtOnce() {
    var token = invite(EMAIL);

    var reply = http.register("not-an-email", token, "short", "   ");

    assertProblem(reply, 422, "INVALID_FIELDS");
    assertThat(fieldErrors(reply.body()))
        .containsExactlyInAnyOrder(
            "email INVALID_FORMAT", "password TOO_SHORT", "displayName REQUIRED");
    assertThat(reply.<List<String>>read("$.fieldErrors[*].message")).allMatch(m -> !m.isBlank());
    assertThat(invitationIsUnused(EMAIL)).isTrue();
    verify(hasher, never()).hash(any());
    assertThat(http.register(EMAIL, token, PASSWORD, "Sam").status()).isEqualTo(201);
  }

  @Test
  void missingFieldsAreRequired() {
    var reply = http.post(REGISTER, "{}");

    assertProblem(reply, 422, "INVALID_FIELDS");
    assertThat(fieldErrors(reply.body()))
        .containsExactlyInAnyOrder(
            "email REQUIRED",
            "password REQUIRED",
            "displayName REQUIRED",
            "invitationToken REQUIRED");
  }

  /** A refusal after the account was saved would leave the person with no way to know. */
  @Test
  void unsupportedHeadersAreRefusedBeforeAnythingIsSaved() {
    var body = Http.registration(EMAIL, invite(EMAIL), PASSWORD, "Sam");

    for (var header : List.of(Map.entry("Accept", "text/html"), Map.entry("Content-Type", "a/b"))) {
      var headers = new LinkedHashMap<>(http.csrfHeaders());
      headers.put(header.getKey(), header.getValue());

      assertProblem(http.send("POST", REGISTER, headers, body), 400, "MALFORMED_REQUEST");
    }
    assertThat(count("users")).isZero();
    assertThat(invitationIsUnused(EMAIL)).isTrue();
  }

  /** Acceptance 16. */
  @Test
  void invitingAgainReplacesTheEarlierLink() {
    var first = invite(EMAIL);
    var second = invite(EMAIL);

    assertProblem(http.register(EMAIL, first, PASSWORD, "Sam"), 422, "INVITATION_INVALID");
    assertThat(http.register(EMAIL, second, PASSWORD, "Sam").status()).isEqualTo(201);
    assertThat(count("allowed_accounts")).isEqualTo(1);
  }

  private static List<String> fieldErrors(String body) {
    List<Map<String, String>> errors = JsonPath.read(body, "$.fieldErrors");
    return errors.stream().map(e -> e.get("field") + " " + e.get("code")).toList();
  }

  private void waitUntilBothAreBlocked() throws InterruptedException {
    var deadline = System.nanoTime() + Duration.ofSeconds(20).toNanos();
    var blocked =
        jdbc.sql(
            "select count(*) from pg_stat_activity"
                + " where wait_event_type = 'Lock' and datname = current_database()");
    while (blocked.query(Long.class).single() < 2) {
      assertThat(System.nanoTime()).as("both requests reach the claim").isLessThan(deadline);
      Thread.sleep(20);
    }
  }
}
