package com.getshitdone;

import static org.assertj.core.api.Assertions.assertThat;

import com.getshitdone.identity.infrastructure.InviteCommand;
import com.getshitdone.support.Browser;
import com.getshitdone.support.Http;
import java.io.ByteArrayOutputStream;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.logging.LogLevel;
import org.springframework.boot.logging.LoggingSystem;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

/**
 * Acceptance case 14 of ID-01A and 12 of ID-03A, and the privacy of event titles (CAL-01A), with
 * logging turned up far beyond what a deployment would use.
 */
@ExtendWith(OutputCaptureExtension.class)
class SecretsInLogsTest extends IntegrationTest {

  private static final String ITEMS = "/api/v1/items";
  private static final String TITLE = "Appointment-nobody-else-may-read";

  /**
   * Spring MVC logs request bodies at these levels, through their toString. Spring's JDBC logging
   * is left alone: at TRACE it prints every SQL parameter, and Spring Session passes the session id
   * as one.
   */
  private static final List<String> LOGGERS =
      List.of(
          "com.getshitdone",
          "org.springframework.web",
          "org.springframework.security",
          "org.springframework.session",
          "org.springframework.transaction",
          "org.hibernate.SQL",
          "org.hibernate.orm.jdbc.bind");

  @Autowired private InviteCommand command;

  private final LoggingSystem logging = LoggingSystem.get(getClass().getClassLoader());

  private final Map<String, LogLevel> before = new LinkedHashMap<>();

  @AfterEach
  void restoreLevels() {
    before.forEach(logging::setLogLevel);
  }

  /**
   * At the usual levels only. With Spring's web logging on DEBUG, its message for unreadable JSON
   * quotes the text it could not read.
   */
  @Test
  void unreadableBodyIsNotQuotedInTheLog(CapturedOutput output) {
    var unquoted = "{\"password\": " + PASSWORD.replace(" ", "") + "}";

    assertThat(http.post(REGISTER, unquoted).status()).isEqualTo(400);

    assertThat(output.getAll())
        .contains("400 MALFORMED_REQUEST")
        .doesNotContain(PASSWORD.replace(" ", ""));
  }

  @Test
  void neitherPasswordNorTokenReachesTheLog(CapturedOutput output) {
    turnUp();
    var link = new ByteArrayOutputStream();

    var exit = command.run(EMAIL, new PrintStream(link, true, StandardCharsets.UTF_8), System.err);
    assertThat(exit).isZero();
    var token = link.toString(StandardCharsets.UTF_8).strip().split("#invite=")[1];

    assertThat(http.register(EMAIL, token, PASSWORD, "Sam").status()).isEqualTo(201);
    assertThat(http.register(EMAIL, token, PASSWORD, "Sam").status()).isEqualTo(422);

    assertThat(output.getAll())
        .as("the capture works, and request bodies are being logged")
        .contains("RegisterRequest[redacted]")
        .doesNotContain(PASSWORD, token);
  }

  @Test
  void loginAndLogoutLogNoPasswordTokenOrSessionId(CapturedOutput output) {
    turnUp();
    var token = invite(EMAIL);
    assertThat(http.register(EMAIL, token, PASSWORD, "Sam").status()).isEqualTo(201);
    var browser = new Browser(http);
    assertThat(browser.logIn(EMAIL, "not the right password").status()).isEqualTo(401);
    var secrets = new ArrayList<>(List.of(PASSWORD, "not the right password", token));
    secrets.add(browser.csrfToken());
    assertThat(browser.logIn(EMAIL, PASSWORD).status()).isEqualTo(200);
    var cookie = browser.cookie("__Host-session");
    secrets.add(cookie);
    secrets.add(new String(Base64.getDecoder().decode(cookie), StandardCharsets.UTF_8));
    secrets.add(browser.csrfToken());
    assertThat(browser.get(ME).status()).isEqualTo(200);
    assertThat(browser.logOut().status()).isEqualTo(204);

    assertThat(output.getAll())
        .as("the capture works, and request bodies are being logged")
        .contains("LoginRequest[redacted]")
        .doesNotContain(secrets);
  }

  /** Not the bound SQL values: logging those prints whatever is stored. */
  @Test
  void savingAndReadingAnEventLogsNoTitle(CapturedOutput output) {
    turnUp(LOGGERS.stream().filter(name -> !name.equals("org.hibernate.orm.jdbc.bind")).toList());
    var browser = registeredAndLoggedIn();
    var key = Map.of("Idempotency-Key", UUID.randomUUID().toString());

    var saved = browser.post(ITEMS, event(), key);
    assertThat(saved.status()).isEqualTo(201);
    assertThat(browser.post(ITEMS, event(), key).status()).isEqualTo(201);
    assertThat(browser.get(saved.header("Location")).status()).isEqualTo(200);
    var week = browser.get("/api/v1/occurrences?from=2027-01-04&to=2027-01-11&zone=UTC");
    assertThat(week.body()).contains(TITLE);

    assertThat(output.getAll())
        .as("the capture works, and request and response bodies are being logged")
        .contains("CreateItemRequest[redacted]", "ItemResponse[id=", "OccurrenceResponse[itemId=")
        .doesNotContain(TITLE);
  }

  @Test
  void changingDeletingAndUndoingLogNoTitleDescriptionOrLocation(CapturedOutput output) {
    turnUp(LOGGERS.stream().filter(name -> !name.equals("org.hibernate.orm.jdbc.bind")).toList());
    var browser = registeredAndLoggedIn();
    var key = Map.of("Idempotency-Key", UUID.randomUUID().toString());
    var path = browser.post(ITEMS, event(), key).header("Location");
    var change =
        Http.json(Map.of("description", "Words-nobody-else", "location", "Room-nobody-else"));

    var changed = browser.patch(path, change, Map.of("If-Match", "\"0\""));
    assertThat(changed.status()).isEqualTo(200);
    var deleted = browser.delete(path, Map.of("If-Match", "\"1\""));
    assertThat(deleted.status()).isEqualTo(200);
    var undo = Http.json(Map.of("token", deleted.<String>read("$.undo.token")));
    assertThat(browser.post("/api/v1/undo", undo).status()).isEqualTo(204);

    assertThat(output.getAll())
        .as("the capture works, and request and response bodies are being logged")
        .contains("ItemChangeRequest[redacted]", "ItemResponse[id=")
        .doesNotContain(TITLE, "Words-nobody-else", "Room-nobody-else");
  }

  /** PostgreSQL's error for a refused row quotes the whole row. */
  @Test
  void aDatabaseErrorLogsNoTitle(CapturedOutput output) {
    var browser = registeredAndLoggedIn();
    jdbc.sql("alter table calendar_items add constraint refused_by_test check (title = '')")
        .update();
    try {
      var key = Map.of("Idempotency-Key", UUID.randomUUID().toString());

      assertThat(browser.post(ITEMS, event(), key).status()).isEqualTo(500);
    } finally {
      jdbc.sql("alter table calendar_items drop constraint refused_by_test").update();
    }

    assertThat(output.getAll())
        .as("the failure was logged in full")
        .contains("Unexpected failure", "refused_by_test")
        .doesNotContain(TITLE);
  }

  private Browser registeredAndLoggedIn() {
    register(EMAIL, PASSWORD, "Sam");
    return loggedIn(EMAIL, PASSWORD);
  }

  private static String event() {
    return Http.json(
        Map.of(
            "type", "EVENT",
            "title", TITLE,
            "timezone", "America/Vancouver",
            "startLocal", "2027-01-04T09:00",
            "endLocal", "2027-01-04T11:00"));
  }

  private void turnUp() {
    turnUp(LOGGERS);
  }

  private void turnUp(List<String> loggers) {
    for (var name : loggers) {
      var configuration = logging.getLoggerConfiguration(name);
      before.put(name, configuration == null ? null : configuration.getConfiguredLevel());
      logging.setLogLevel(name, LogLevel.TRACE);
    }
  }
}
