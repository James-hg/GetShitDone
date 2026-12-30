package com.getshitdone;

import static org.assertj.core.api.Assertions.assertThat;

import com.getshitdone.support.Browser;
import com.getshitdone.support.Http;
import com.jayway.jsonpath.JsonPath;
import java.sql.Connection;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import javax.sql.DataSource;
import org.springframework.beans.factory.annotation.Autowired;

/** What the tests of events share: two people, and how to save an event. */
abstract class ItemTest extends IntegrationTest {

  static final String ITEMS = "/api/v1/items";
  static final String CATEGORIES = "/api/v1/categories";
  static final String ANA = "kim@example.com";
  static final String ANA_PASSWORD = "nine sleepy badgers";

  @Autowired DataSource dataSource;

  Browser sam() {
    register(EMAIL, PASSWORD, "Sam");
    return loggedIn(EMAIL, PASSWORD);
  }

  Browser ana() {
    register(ANA, ANA_PASSWORD, "Ana");
    return loggedIn(ANA, ANA_PASSWORD);
  }

  /** The contract's example, without a category. A test changes what it cares about. */
  static Map<String, Object> event() {
    var event = new LinkedHashMap<String, Object>();
    event.put("type", "EVENT");
    event.put("title", "Java lecture");
    event.put("timezone", "America/Vancouver");
    event.put("startLocal", "2027-01-04T09:00");
    event.put("endLocal", "2027-01-04T11:00");
    return event;
  }

  static Map<String, Object> event(String field, Object value) {
    var event = event();
    event.put(field, value);
    return event;
  }

  static Map<String, Object> between(String zone, String start, String end) {
    var event = event();
    event.put("timezone", zone);
    event.put("startLocal", start);
    event.put("endLocal", end);
    return event;
  }

  static Http.Reply save(Browser browser, UUID key, Map<String, Object> event) {
    return browser.post(ITEMS, Http.json(event), Map.of("Idempotency-Key", key.toString()));
  }

  static Http.Reply save(Browser browser, Map<String, Object> event) {
    return save(browser, UUID.randomUUID(), event);
  }

  /** The headers of a save, for requests that are sent without waiting. */
  static Map<String, String> headersWith(Browser browser, UUID key) {
    var headers = browser.headers();
    headers.put("Idempotency-Key", key.toString());
    return headers;
  }

  static String categoryId(Browser browser, String name) {
    List<String> ids =
        JsonPath.read(browser.get(CATEGORIES).body(), "$[?(@.name == '" + name + "')].id");
    assertThat(ids).hasSize(1);
    return ids.getFirst();
  }

  static List<String> fieldErrors(Http.Reply reply) {
    assertProblem(reply, 422, "INVALID_FIELDS");
    List<Map<String, Object>> errors = reply.read("$.fieldErrors");
    return errors.stream().map(e -> e.get("field") + " " + e.get("code")).toList();
  }

  static Map<String, Object> withoutRequestId(Http.Reply reply) {
    Map<String, Object> body = reply.read("$");
    body.remove("requestId");
    return body;
  }

  /** Until this many database sessions are waiting for a lock. */
  void waitUntilBlocked(int sessions) throws InterruptedException {
    var deadline = System.nanoTime() + Duration.ofSeconds(20).toNanos();
    var blocked =
        jdbc.sql(
            "select count(*) from pg_stat_activity"
                + " where wait_event_type = 'Lock' and datname = current_database()");
    while (blocked.query(Long.class).single() < sessions) {
      assertThat(System.nanoTime()).as("%s requests are waiting", sessions).isLessThan(deadline);
      Thread.sleep(20);
    }
  }

  /** A connection holding a lock until it commits or closes. */
  Connection holding(String lockStatement) throws Exception {
    var holder = dataSource.getConnection();
    holder.setAutoCommit(false);
    try (var statement = holder.createStatement()) {
      statement.execute(lockStatement);
    }
    return holder;
  }
}
