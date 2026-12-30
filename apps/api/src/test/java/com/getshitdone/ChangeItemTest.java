package com.getshitdone;

import static org.assertj.core.api.Assertions.assertThat;

import com.getshitdone.support.Browser;
import com.getshitdone.support.Http;
import java.sql.Connection;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.AfterEach;

/** What the tests of changing, deleting and undoing share. */
abstract class ChangeItemTest extends ItemTest {

  static final String UNDO = "/api/v1/undo";
  static final String OCCURRENCES =
      "/api/v1/occurrences?from=2027-01-04&to=2027-01-11&zone=America/Vancouver";

  private final List<String> triggers = new ArrayList<>();

  @AfterEach
  void removeTriggers() {
    triggers.forEach(function -> jdbc.sql("drop function " + function + "() cascade").update());
    triggers.clear();
  }

  /** Makes the database fail at, for example, "insert on undo_records". */
  void refuse(String when) {
    trigger("refuse", when, "raise exception 'refused by the test'");
  }

  private void trigger(String function, String when, String body) {
    jdbc.sql(
            "create function "
                + function
                + "() returns trigger language plpgsql as $$ begin "
                + body
                + "; end $$")
        .update();
    jdbc.sql(
            "create trigger "
                + function
                + " before "
                + when
                + " for each row execute function "
                + function
                + "()")
        .update();
    triggers.add(function);
  }

  static Map<String, String> ifMatch(long version) {
    return Map.of("If-Match", "\"" + version + "\"");
  }

  /** A change is written as field, value, field, value, so that a value can be null. */
  static String body(Object... pairs) {
    var body = new LinkedHashMap<String, Object>();
    for (var i = 0; i < pairs.length; i += 2) {
      body.put((String) pairs[i], pairs[i + 1]);
    }
    return Http.json(body);
  }

  static Http.Reply change(Browser browser, String path, long version, Object... pairs) {
    return browser.patch(path, body(pairs), ifMatch(version));
  }

  static Http.Reply delete(Browser browser, String path, long version) {
    return browser.delete(path, ifMatch(version));
  }

  static Http.Reply undo(Browser browser, String token) {
    return browser.post(UNDO, body("token", token));
  }

  static String token(Http.Reply reply) {
    assertThat(reply.status()).isEqualTo(200);
    return reply.read("$.undo.token");
  }

  /** Saves the event and returns its address. */
  static String saved(Browser browser, Map<String, Object> event) {
    var reply = save(browser, event);
    assertThat(reply.status()).isEqualTo(201);
    return reply.header("Location");
  }

  static Map<String, Object> item(Browser browser, String path) {
    var reply = browser.get(path);
    assertThat(reply.status()).isEqualTo(200);
    return reply.read("$");
  }

  static CompletableFuture<Http.Reply> later(
      Browser browser, Http http, String method, String path, Map<String, String> extra, String b) {
    var headers = browser.headers();
    headers.putAll(extra);
    return http.sendAsync(method, path, headers, b);
  }

  /** Every column of every item, as the database holds it, by id. */
  Map<String, Map<String, Object>> rows() {
    var rows = new HashMap<String, Map<String, Object>>();
    jdbc.sql("select to_jsonb(i)::text from calendar_items i")
        .query(String.class)
        .list()
        .forEach(text -> {
          Map<String, Object> row = com.jayway.jsonpath.JsonPath.read(text, "$");
          rows.put((String) row.get("id"), row);
        });
    return rows;
  }

  static String id(String path) {
    return UUID.fromString(path.substring(path.lastIndexOf('/') + 1)).toString();
  }

  void pass(Duration time) {
    clock.advance(time);
  }

  /** Whether nobody holds the item's row. */
  boolean isUnlocked(String path) throws Exception {
    try (Connection other = dataSource.getConnection();
        var statement =
            other.prepareStatement("select 1 from calendar_items where id = ? for update nowait")) {
      other.setAutoCommit(false);
      statement.setObject(1, UUID.fromString(id(path)));
      try {
        statement.executeQuery().close();
        return true;
      } catch (java.sql.SQLException e) {
        return false;
      } finally {
        other.rollback();
      }
    }
  }
}
