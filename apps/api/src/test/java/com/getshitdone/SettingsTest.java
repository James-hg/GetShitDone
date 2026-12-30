package com.getshitdone;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;

import com.getshitdone.calendar.CategorySetup;
import com.getshitdone.preferences.PreferencesSetup;
import com.getshitdone.shared.OwnerId;
import com.getshitdone.support.Browser;
import com.getshitdone.support.Http;
import com.jayway.jsonpath.JsonPath;
import java.sql.Connection;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.IllegalTransactionStateException;

/** The acceptance cases of docs/tickets/PREF-01A.md, except 9, which is in RestartTest. */
class SettingsTest extends IntegrationTest {

  private static final String PREFERENCES = "/api/v1/preferences";
  private static final String CATEGORIES = "/api/v1/categories";
  private static final String ANA = "kim@example.com";
  private static final String ANA_PASSWORD = "nine sleepy badgers";

  @Autowired private DataSource dataSource;
  @Autowired private PreferencesSetup preferencesSetup;
  @Autowired private CategorySetup categorySetup;

  /** Acceptance 1. */
  @Test
  void aNewAccountHasItsZoneAndFourCategories() {
    var sam = sam();

    var preferences = sam.get(PREFERENCES);
    var categories = sam.get(CATEGORIES);

    assertThat(preferences.status()).isEqualTo(200);
    assertThat(preferences.<Map<String, Object>>read("$"))
        .isEqualTo(Map.of("timezone", "America/Vancouver"));
    assertThat(categories.status()).isEqualTo(200);
    assertThat(categories.<List<Map<String, Object>>>read("$"))
        .allSatisfy(category ->
            assertThat(category).containsOnlyKeys("id", "name", "color", "countsTowardWorkload"))
        .extracting(c -> c.get("name"), c -> c.get("color"), c -> c.get("countsTowardWorkload"))
        .containsExactly(
            tuple("Health", "#15803d", false),
            tuple("Personal", "#7c3aed", false),
            tuple("School", "#2563eb", true),
            tuple("Work", "#b45309", true));
  }

  /** Acceptance 2. */
  @ParameterizedTest
  @NullSource
  @ValueSource(strings = {"", "  ", "+02:00", "Mars/Base", "america/vancouver"})
  void aBadZoneCreatesNoAccountAndKeepsTheInvitation(String zone) {
    var token = invite(EMAIL);

    var reply = http.post(REGISTER, Http.registration(EMAIL, token, PASSWORD, "Sam", zone));

    assertProblem(reply, 422, "INVALID_FIELDS");
    var code = zone == null || zone.isBlank() ? "REQUIRED" : "INVALID_FORMAT";
    assertThat(fieldErrors(reply)).containsExactly("timezone " + code);
    assertNothingWasCreated();
    assertThat(invitationIsUnused(EMAIL)).isTrue();
    assertThat(http.register(EMAIL, token, PASSWORD, "Sam").status()).isEqualTo(201);
  }

  @Test
  void identityReportsItsOwnFieldsBeforeTheZone() {
    var reply =
        http.post(REGISTER, Http.registration(EMAIL, invite(EMAIL), "short", "Sam", "+02:00"));

    assertProblem(reply, 422, "INVALID_FIELDS");
    assertThat(fieldErrors(reply)).containsExactly("password TOO_SHORT");
  }

  /** Acceptance 3. */
  @Test
  void failureWhileCreatingCategoriesUndoesEverything() {
    var token = invite(EMAIL);
    jdbc.sql(
            "create function refuse_category() returns trigger language plpgsql as"
                + " $$ begin raise exception 'refused by the test'; end $$")
        .update();
    jdbc.sql(
            "create trigger refuse_category before insert on categories"
                + " for each row when (new.name = 'Personal') execute function refuse_category()")
        .update();
    try {
      assertProblem(http.register(EMAIL, token, PASSWORD, "Sam"), 500, "INTERNAL");

      assertNothingWasCreated();
      assertThat(invitationIsUnused(EMAIL)).isTrue();
    } finally {
      jdbc.sql("drop function refuse_category() cascade").update();
    }

    assertThat(http.register(EMAIL, token, PASSWORD, "Sam").status()).isEqualTo(201);
    assertThat(count("categories")).isEqualTo(4);
  }

  /** Acceptance 4. */
  @Test
  void anotherPersonsCategoryLooksExactlyLikeAMissingOne() {
    var sam = sam();
    var ana = ana();
    var sams = idOf(sam, "School");
    var random = UUID.randomUUID().toString();
    var before = sam.get(CATEGORIES).body();

    assertThat(ana.get(CATEGORIES).body()).doesNotContain(sams);

    // Bad values too: they must not be judged before the category is found.
    for (var body : List.of("{\"name\":\"Taken over\"}", "{\"color\":\"red\"}", "{}")) {
      var foreign = ana.patch(CATEGORIES + "/" + sams, body);
      var missing = ana.patch(CATEGORIES + "/" + random, body);
      assertProblem(foreign, 404, "NOT_FOUND");
      assertSameButRequestId(foreign, missing);
    }
    var foreign = ana.delete(CATEGORIES + "/" + sams);
    var missing = ana.delete(CATEGORIES + "/" + random);
    assertProblem(foreign, 404, "NOT_FOUND");
    assertSameButRequestId(foreign, missing);

    assertThat(sam.get(CATEGORIES).body()).isEqualTo(before);
  }

  @Test
  void settingsBelongToOneAccount() {
    var sam = sam();
    var ana = ana();

    assertThat(ana.patch(PREFERENCES, "{\"timezone\":\"Europe/Paris\"}").status()).isEqualTo(200);

    assertThat(sam.get(PREFERENCES).<String>read("$.timezone")).isEqualTo("America/Vancouver");
    assertThat(ana.get(PREFERENCES).<String>read("$.timezone")).isEqualTo("Europe/Paris");
  }

  @Test
  void theZoneCanBeChangedAndOmittedOrNullLeavesIt() {
    var sam = sam();

    var changed = sam.patch(PREFERENCES, "{\"timezone\":\"Asia/Calcutta\"}");

    assertThat(changed.status()).isEqualTo(200);
    assertThat(changed.<String>read("$.timezone")).isEqualTo("Asia/Calcutta");
    for (var body : List.of("{}", "{\"timezone\":null}")) {
      var reply = sam.patch(PREFERENCES, body);
      assertThat(reply.status()).isEqualTo(200);
      assertThat(reply.<String>read("$.timezone")).isEqualTo("Asia/Calcutta");
    }
    for (var bad : List.of("", "+02:00", "europe/paris")) {
      var reply = sam.patch(PREFERENCES, Http.json(Map.of("timezone", bad)));
      assertProblem(reply, 422, "INVALID_FIELDS");
      assertThat(fieldErrors(reply))
          .containsExactly("timezone " + (bad.isEmpty() ? "REQUIRED" : "INVALID_FORMAT"));
    }
    assertThat(sam.get(PREFERENCES).<String>read("$.timezone")).isEqualTo("Asia/Calcutta");
  }

  @Test
  void categoriesAreAddedListedByNameIgnoringCaseAndDeleted() {
    var sam = sam();

    var created = add(sam, "  gym ", "#AA00FF", false);

    assertThat(created.status()).isEqualTo(201);
    assertThat(created.<String>read("$.name")).isEqualTo("gym");
    assertThat(created.<String>read("$.color")).isEqualTo("#aa00ff");
    assertThat(created.<Boolean>read("$.countsTowardWorkload")).isFalse();
    assertThat(names(sam)).containsExactly("gym", "Health", "Personal", "School", "Work");

    var path = CATEGORIES + "/" + created.<String>read("$.id");
    var deleted = sam.delete(path);

    assertThat(deleted.status()).isEqualTo(200);
    assertThat(deleted.<Integer>read("$.undo.seconds")).isEqualTo(30);
    assertThat(names(sam)).containsExactly("Health", "Personal", "School", "Work");
    assertProblem(sam.delete(path), 404, "NOT_FOUND");
  }

  /** Acceptance 5. */
  @Test
  void aNameIsTakenWhateverItsCaseSpacingOrForm() {
    var sam = sam();
    var ana = ana();

    assertNameTaken(add(sam, " school ", "#000000", true));
    assertThat(add(sam, "Caf\u00e9", "#000000", true).status()).isEqualTo(201);
    assertNameTaken(add(sam, "CAFE\u0301", "#000000", true));
    assertNameTaken(sam.patch(CATEGORIES + "/" + idOf(sam, "Work"), "{\"name\":\"SCHOOL\"}"));
    assertThat(names(sam)).containsExactly("Caf\u00e9", "Health", "Personal", "School", "Work");

    // Sam's names do not count against Ana, who has removed her own.
    assertThat(ana.delete(CATEGORIES + "/" + idOf(ana, "School")).status()).isEqualTo(200);
    assertThat(add(ana, " school ", "#000000", true).status()).isEqualTo(201);
    assertThat(add(ana, "Caf\u00e9", "#000000", true).status()).isEqualTo(201);
  }

  @Test
  void renamingToItsOwnNameOrChangingOnlyItsCaseWorks() {
    var sam = sam();
    var path = CATEGORIES + "/" + idOf(sam, "School");

    assertThat(sam.patch(path, "{\"name\":\"School\"}").status()).isEqualTo(200);
    var reply = sam.patch(path, "{\"name\":\" SCHOOL \"}");

    assertThat(reply.status()).isEqualTo(200);
    assertThat(reply.<String>read("$.name")).isEqualTo("SCHOOL");
    assertThat(names(sam)).contains("SCHOOL").doesNotContain("School");
  }

  /** Acceptance 6. */
  @Test
  void twoRequestsAtTheSameMomentAddOneCategory() throws Exception {
    var sam = sam();
    var body = "{\"name\":\"Gym\",\"color\":\"#000000\",\"countsTowardWorkload\":false}";

    CompletableFuture<Http.Reply> first;
    CompletableFuture<Http.Reply> second;
    try (Connection holder = dataSource.getConnection()) {
      // Lets both requests read but not write, so that both are adding the name at once.
      holder.setAutoCommit(false);
      try (var lock = holder.createStatement()) {
        lock.execute("lock table categories in share mode");
      }
      first = http.postAsync(CATEGORIES, sam.headers(), body);
      second = http.postAsync(CATEGORIES, sam.headers(), body);
      waitUntilBothAreBlocked();
      holder.commit();
    }

    var replies = List.of(first.get(), second.get());
    assertThat(replies).extracting(Http.Reply::status).containsExactlyInAnyOrder(201, 422);
    assertNameTaken(replies.stream().filter(r -> r.status() == 422).findFirst().orElseThrow());
    assertThat(
            jdbc.sql("select count(*) from categories where name = 'Gym'")
                .query(Long.class)
                .single())
        .isEqualTo(1);
  }

  /** Only the name index means "already used". */
  @Test
  void anyOtherConstraintErrorStaysAnInternalError() {
    var sam = sam();
    jdbc.sql("alter table categories add constraint refused_by_test check (color <> '#000000')")
        .update();
    try {
      assertProblem(add(sam, "Gym", "#000000", true), 500, "INTERNAL");
      assertProblem(
          sam.patch(CATEGORIES + "/" + idOf(sam, "Work"), "{\"color\":\"#000000\"}"),
          500,
          "INTERNAL");
    } finally {
      jdbc.sql("alter table categories drop constraint refused_by_test").update();
    }
  }

  /** Acceptance 7. */
  @Test
  void changingOneFieldLeavesTheRest() {
    var sam = sam();
    var id = idOf(sam, "School");
    var path = CATEGORIES + "/" + id;

    var color = sam.patch(path, "{\"color\":\"#ABCDEF\"}");

    assertThat(color.status()).isEqualTo(200);
    assertThat(color.<Map<String, Object>>read("$"))
        .isEqualTo(
            Map.of("id", id, "name", "School", "color", "#abcdef", "countsTowardWorkload", true));

    var workload = sam.patch(path, "{\"countsTowardWorkload\":false,\"name\":null}");

    var expected =
        Map.<String, Object>of(
            "id", id, "name", "School", "color", "#abcdef", "countsTowardWorkload", false);
    assertThat(workload.<Map<String, Object>>read("$")).isEqualTo(expected);
    assertThat(sam.patch(path, "{}").<Map<String, Object>>read("$")).isEqualTo(expected);
    List<Map<String, Object>> stored =
        JsonPath.read(sam.get(CATEGORIES).body(), "$[?(@.name == 'School')]");
    assertThat(stored).containsExactly(expected);
  }

  /** Acceptance 8. */
  @Test
  void everyBadFieldIsNamedAtOnce() {
    var sam = sam();

    var empty = sam.post(CATEGORIES, "{\"name\":\"\",\"color\":\"red\"}");
    var tooLong = sam.post(CATEGORIES, Http.json(Map.of("name", "a".repeat(51), "color", "#abc")));
    var nothing = sam.post(CATEGORIES, "{}");
    var change =
        sam.patch(CATEGORIES + "/" + idOf(sam, "Work"), "{\"name\":\" \",\"color\":\"#abc\"}");

    for (var reply : List.of(empty, tooLong, nothing, change)) {
      assertProblem(reply, 422, "INVALID_FIELDS");
    }
    assertThat(fieldErrors(empty))
        .containsExactlyInAnyOrder(
            "name REQUIRED", "color INVALID_FORMAT", "countsTowardWorkload REQUIRED");
    assertThat(fieldErrors(tooLong))
        .containsExactlyInAnyOrder(
            "name TOO_LONG", "color INVALID_FORMAT", "countsTowardWorkload REQUIRED");
    assertThat(fieldErrors(nothing))
        .containsExactlyInAnyOrder(
            "name REQUIRED", "color REQUIRED", "countsTowardWorkload REQUIRED");
    assertThat(fieldErrors(change))
        .containsExactlyInAnyOrder("name REQUIRED", "color INVALID_FORMAT");
    assertThat(count("categories")).isEqualTo(4);
  }

  @Test
  void whatCannotBeReadIsMalformed() {
    var sam = sam();

    assertProblem(sam.patch(CATEGORIES + "/not-a-uuid", "{}"), 400, "MALFORMED_REQUEST");
    assertProblem(sam.delete(CATEGORIES + "/not-a-uuid"), 400, "MALFORMED_REQUEST");
    assertProblem(sam.post(CATEGORIES, "{"), 400, "MALFORMED_REQUEST");
    assertProblem(sam.patch(PREFERENCES, "[]"), 400, "MALFORMED_REQUEST");
  }

  /** Acceptance 10. */
  @Test
  void everyNewEndpointNeedsALogin() {
    var id = CATEGORIES + "/" + UUID.randomUUID();
    var headers = http.csrfHeaders();
    var body = "{\"name\":\"Gym\",\"color\":\"#000000\",\"countsTowardWorkload\":false}";

    var replies =
        List.of(
            http.get(PREFERENCES),
            http.send("PATCH", PREFERENCES, headers, "{\"timezone\":\"UTC\"}"),
            http.get(CATEGORIES),
            http.send("POST", CATEGORIES, headers, body),
            http.send("PATCH", id, headers, body),
            http.send("DELETE", id, headers, null));

    replies.forEach(reply -> assertProblem(reply, 401, "UNAUTHENTICATED"));
    assertThat(count("categories")).isZero();
  }

  @Test
  void aChangeWithoutTheCsrfTokenIsRefused() {
    var sam = sam();
    var headers = sam.headers();
    headers.remove("X-XSRF-TOKEN");

    var reply = http.send("PATCH", PREFERENCES, headers, "{\"timezone\":\"UTC\"}");

    assertProblem(reply, 403, "CSRF_INVALID");
    assertThat(sam.get(PREFERENCES).<String>read("$.timezone")).isEqualTo("America/Vancouver");
  }

  /** Acceptance 11. */
  @Test
  void setupOutsideATransactionFailsAtOnce() {
    var nobody = new OwnerId(UUID.randomUUID());

    assertThatThrownBy(() -> preferencesSetup.createDefaults(nobody, "UTC"))
        .isInstanceOf(IllegalTransactionStateException.class);
    assertThatThrownBy(() -> categorySetup.createDefaults(nobody))
        .isInstanceOf(IllegalTransactionStateException.class);
    assertNothingWasCreated();
  }

  private Browser sam() {
    register(EMAIL, PASSWORD, "Sam");
    return loggedIn(EMAIL, PASSWORD);
  }

  private Browser ana() {
    register(ANA, ANA_PASSWORD, "Ana");
    return loggedIn(ANA, ANA_PASSWORD);
  }

  private void assertNothingWasCreated() {
    assertThat(count("users")).isZero();
    assertThat(count("user_preferences")).isZero();
    assertThat(count("categories")).isZero();
    assertThat(count("onboarding_progress")).isZero();
  }

  private static Http.Reply add(Browser browser, String name, String color, boolean counts) {
    return browser.post(
        CATEGORIES,
        Http.json(Map.of("name", name, "color", color, "countsTowardWorkload", counts)));
  }

  private static List<String> names(Browser browser) {
    return browser.get(CATEGORIES).read("$[*].name");
  }

  private static String idOf(Browser browser, String name) {
    List<String> ids =
        JsonPath.read(browser.get(CATEGORIES).body(), "$[?(@.name == '" + name + "')].id");
    assertThat(ids).hasSize(1);
    return ids.getFirst();
  }

  private static List<String> fieldErrors(Http.Reply reply) {
    List<Map<String, String>> errors = reply.read("$.fieldErrors");
    return errors.stream().map(e -> e.get("field") + " " + e.get("code")).toList();
  }

  private static void assertNameTaken(Http.Reply reply) {
    assertProblem(reply, 422, "INVALID_FIELDS");
    assertThat(fieldErrors(reply)).containsExactly("name ALREADY_USED");
  }

  private static void assertSameButRequestId(Http.Reply one, Http.Reply other) {
    assertThat(one.status()).isEqualTo(other.status());
    assertThat(one.header("Content-Type")).isEqualTo(other.header("Content-Type"));
    Map<String, Object> first = one.read("$");
    Map<String, Object> second = other.read("$");
    first.remove("requestId");
    second.remove("requestId");
    assertThat(first).isEqualTo(second);
  }

  private void waitUntilBothAreBlocked() throws InterruptedException {
    var deadline = System.nanoTime() + Duration.ofSeconds(20).toNanos();
    var blocked =
        jdbc.sql(
            "select count(*) from pg_stat_activity"
                + " where wait_event_type = 'Lock' and datname = current_database()");
    while (blocked.query(Long.class).single() < 2) {
      assertThat(System.nanoTime()).as("both requests reach the insert").isLessThan(deadline);
      Thread.sleep(20);
    }
  }
}
