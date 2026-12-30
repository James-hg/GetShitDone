package com.getshitdone;

import static org.assertj.core.api.Assertions.assertThat;

import com.getshitdone.support.Http;
import com.zaxxer.hikari.HikariDataSource;
import java.sql.Connection;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

/** Changing an event: acceptance 1 to 10, 19, 21 and 22 of docs/tickets/CAL-03A.md. */
class ChangeEventTest extends ChangeItemTest {

  /** Acceptance 1, 2 and 3. */
  @Test
  void anEventIsMovedUndoneAndThenRefusedFromAnOldVersion() {
    var sam = sam();
    var path = saved(sam, event("categoryId", categoryId(sam, "School")));
    var before = rows().get(id(path));

    var moved =
        change(
            sam,
            path,
            0,
            "startLocal",
            "2027-01-04T10:00",
            "endLocal",
            "2027-01-04T12:00",
            "timezone",
            "America/Vancouver");

    assertThat(moved.status()).isEqualTo(200);
    assertThat(moved.header("ETag")).isEqualTo("\"1\"");
    assertThat(moved.<Integer>read("$.item.version")).isEqualTo(1);
    assertThat(moved.<String>read("$.item.startAt")).isEqualTo("2027-01-04T10:00:00-07:00");
    assertThat(moved.<String>read("$.item.endLocal")).isEqualTo("2027-01-04T12:00");
    assertThat(moved.<Integer>read("$.undo.seconds")).isEqualTo(30);
    assertThat(item(sam, path)).isEqualTo(moved.<Map<String, Object>>read("$.item"));
    var week = sam.get(OCCURRENCES);
    assertThat(week.<String>read("$[0].startLocal")).isEqualTo("2027-01-04T10:00");
    assertThat(week.<Integer>read("$[0].version")).isEqualTo(1);

    var undone = undo(sam, token(moved));

    assertThat(undone.status()).isEqualTo(204);
    before.put("version", 2);
    assertThat(rows().get(id(path))).isEqualTo(before);

    var stale = change(sam, path, 1, "title", "Java lab");

    assertProblem(stale, 412, "CHANGED_SINCE");
    assertThat(rows().get(id(path))).isEqualTo(before);
  }

  /** Acceptance 4. */
  @Test
  void ofTwoChangesFromOneVersionAtTheSameMomentOneIsSaved() throws Exception {
    var sam = sam();
    var path = saved(sam, event());

    CompletableFuture<Http.Reply> first;
    CompletableFuture<Http.Reply> second;
    try (Connection holder = holding("select 1 from calendar_items for update")) {
      first = later(sam, http, "PATCH", path, ifMatch(0), body("title", "Java lab"));
      second = later(sam, http, "PATCH", path, ifMatch(0), body("title", "Java seminar"));
      waitUntilBlocked(2);
      holder.commit();
    }

    assertThat(List.of(first.get().status(), second.get().status()))
        .containsExactlyInAnyOrder(200, 412);
    assertThat(item(sam, path)).containsEntry("version", 1);
    assertThat(count("undo_records")).isEqualTo(1);
  }

  /** Acceptance 5. */
  @Test
  void sendingAChangeAgainGetsTheSameAnswer() {
    // So that no second passes between the two answers.
    clock.freeze();
    var sam = sam();
    var path = saved(sam, event());
    var first = change(sam, path, 0, "title", "Java lab");

    var again = change(sam, path, 0, "title", "  Java lab ");

    assertThat(again.status()).isEqualTo(200);
    assertThat(again.body()).isEqualTo(first.body());
    assertThat(again.header("ETag")).isEqualTo("\"1\"");
    assertThat(count("undo_records")).isEqualTo(1);
  }

  @Test
  void theSameChangeSentTwiceAtTheSameMomentIsSavedOnce() throws Exception {
    clock.freeze();
    var sam = sam();
    var path = saved(sam, event());

    CompletableFuture<Http.Reply> first;
    CompletableFuture<Http.Reply> second;
    try (Connection holder = holding("select 1 from calendar_items for update")) {
      first = later(sam, http, "PATCH", path, ifMatch(0), body("title", "Java lab"));
      second = later(sam, http, "PATCH", path, ifMatch(0), body("title", "Java lab"));
      waitUntilBlocked(2);
      holder.commit();
    }

    assertThat(first.get().status()).isEqualTo(200);
    assertThat(second.get().body()).isEqualTo(first.get().body());
    assertThat(item(sam, path)).containsEntry("version", 1);
    assertThat(count("undo_records")).isEqualTo(1);
  }

  /** Only a repeat of the change that made the current version gets an undo. */
  @Test
  void nothingDifferentSucceedsFromAnyVersionAndKeepsNoUndo() {
    var sam = sam();
    var path = saved(sam, event());
    change(sam, path, 0, "title", "Java lab");
    var second = token(change(sam, path, 1, "location", "Room 1"));

    for (var version : new long[] {0, 2, 7}) {
      var reply = change(sam, path, version, "title", "Java lab");
      assertThat(reply.status()).isEqualTo(200);
      assertThat(reply.<Map<String, Object>>read("$")).containsEntry("undo", null);
      assertThat(reply.<Integer>read("$.item.version")).isEqualTo(2);
    }
    assertThat(change(sam, path, 1).<String>read("$.undo.token")).isEqualTo(second);
    assertThat(undo(sam, second).status()).isEqualTo(204);
    // Version 3 was made by an undo, which cannot be undone.
    assertThat(change(sam, path, 2).<Map<String, Object>>read("$")).containsEntry("undo", null);
    assertThat(count("undo_records")).isEqualTo(2);
  }

  /** Acceptance 6 and 7. */
  @Test
  void anOmittedFieldStaysAndANullOneIsCleared() {
    var sam = sam();
    var school = categoryId(sam, "School");
    var event = event("categoryId", school);
    event.put("description", "Bring the slides");
    event.put("location", "Room 1");
    var path = saved(sam, event);

    var retitled = change(sam, path, 0, "title", "Java lab");

    assertThat(retitled.<String>read("$.item.categoryId")).isEqualTo(school);
    assertThat(retitled.<String>read("$.item.description")).isEqualTo("Bring the slides");
    assertThat(retitled.<String>read("$.item.location")).isEqualTo("Room 1");
    assertThat(retitled.<Boolean>read("$.item.countsTowardWorkload")).isTrue();
    assertThat(retitled.<String>read("$.item.startLocal")).isEqualTo("2027-01-04T09:00");
    assertThat(sam.get(OCCURRENCES).<String>read("$[0].location")).isEqualTo("Room 1");

    var cleared = change(sam, path, 1, "categoryId", null, "description", null, "location", null);

    assertThat(cleared.<Map<String, Object>>read("$.item"))
        .containsEntry("categoryId", null)
        .containsEntry("description", null)
        .containsEntry("location", null)
        .containsEntry("countsTowardWorkload", false)
        .containsEntry("title", "Java lab");
    assertThat(fieldErrors(change(sam, path, 2, "title", null))).containsExactly("title REQUIRED");
    assertThat(item(sam, path)).containsEntry("version", 2);
  }

  /** Acceptance 8. */
  @Test
  void theWorkloadSettingIsTakenAfreshOnlyWhenTheCategoryChanges() {
    var sam = sam();
    var school = categoryId(sam, "School");
    var personal = categoryId(sam, "Personal");
    var path = saved(sam, event("categoryId", school));

    var moved = change(sam, path, 0, "categoryId", personal);

    assertThat(moved.<Boolean>read("$.item.countsTowardWorkload")).isFalse();

    change(sam, path, 1, "countsTowardWorkload", true);
    var same = change(sam, path, 2, "categoryId", personal);

    assertThat(same.<Boolean>read("$.item.countsTowardWorkload")).isTrue();
    assertThat(same.<Integer>read("$.item.version")).isEqualTo(2);

    // Null takes the category's setting afresh. A stated value wins over a new category's.
    var afresh = change(sam, path, 2, "countsTowardWorkload", null);
    assertThat(afresh.<Boolean>read("$.item.countsTowardWorkload")).isFalse();
    var stated = change(sam, path, 3, "categoryId", school, "countsTowardWorkload", false);
    assertThat(stated.<Boolean>read("$.item.countsTowardWorkload")).isFalse();
  }

  @Test
  void blockingAvailabilityCanBeSaidAndNullMeansYes() {
    var sam = sam();
    var path = saved(sam, event("blocksAvailability", false));
    assertThat(item(sam, path)).containsEntry("blocksAvailability", false);

    assertThat(change(sam, path, 0, "title", "Java lab").<Boolean>read("$.item.blocksAvailability"))
        .isFalse();
    assertThat(
            change(sam, path, 1, "blocksAvailability", null)
                .<Boolean>read("$.item.blocksAvailability"))
        .isTrue();
    assertThat(
            change(sam, path, 2, "blocksAvailability", false)
                .<Boolean>read("$.item.blocksAvailability"))
        .isFalse();
  }

  /** Acceptance 9. */
  @ParameterizedTest
  @CsvSource(
      delimiter = '|',
      value = {
        "startLocal | 2027-01-04T10:00  | endLocal   | timezone",
        "endLocal   | 2027-01-04T12:00  | startLocal | timezone",
        "timezone   | America/Vancouver | startLocal | endLocal"
      })
  void theThreeTimeFieldsGoTogether(String sent, String value, String missing, String other) {
    var sam = sam();
    var path = saved(sam, event());

    var reply = change(sam, path, 0, sent, value);

    assertThat(fieldErrors(reply))
        .containsExactlyInAnyOrder(missing + " REQUIRED", other + " REQUIRED");
    assertThat(item(sam, path)).containsEntry("version", 0);
  }

  @Test
  void changedTimesFollowTheRulesOfNewOnes() {
    var sam = sam();
    var path = saved(sam, event());

    var reply =
        change(
            sam,
            path,
            0,
            "title",
            "",
            "startLocal",
            "2027-03-14T02:30",
            "endLocal",
            "2027-03-14T04:00",
            "timezone",
            "America/Toronto");

    assertThat(fieldErrors(reply))
        .containsExactlyInAnyOrder("title REQUIRED", "startLocal TIME_DOES_NOT_EXIST");
    assertProblem(change(sam, path, 0, "startLocal", "banana"), 400, "MALFORMED_REQUEST");
    assertProblem(change(sam, path, 0, "categoryId", "banana"), 400, "MALFORMED_REQUEST");
    assertThat(fieldErrors(change(sam, path, 0, "categoryId", UUID.randomUUID().toString())))
        .containsExactly("categoryId UNKNOWN");
    var anas = categoryId(ana(), "School");
    assertThat(fieldErrors(change(sam, path, 0, "categoryId", anas)))
        .containsExactly("categoryId UNKNOWN");
    assertThat(item(sam, path)).containsEntry("version", 0);
  }

  /** The person has to look at the event again anyway. */
  @Test
  void invalidFieldsFromAnOldVersionAreAChangeThatCameTooLate() {
    var sam = sam();
    var path = saved(sam, event());
    change(sam, path, 0, "title", "Java lab");

    assertProblem(change(sam, path, 0, "title", ""), 412, "CHANGED_SINCE");
    assertProblem(
        change(sam, path, 0, "categoryId", UUID.randomUUID().toString()), 412, "CHANGED_SINCE");
    assertThat(fieldErrors(change(sam, path, 1, "title", ""))).containsExactly("title REQUIRED");
  }

  /** Acceptance 10. The stored length can end in the second 01:30, which cannot be typed. */
  @Test
  void equalTimesAreLeftAloneInARepeatedHour() {
    var sam = sam();
    var path = saved(sam, between("America/Toronto", "2027-11-07T00:30", "2027-11-07T01:30"));
    jdbc.sql("update calendar_items set duration_minutes = 120").update();
    assertThat(item(sam, path))
        .containsEntry("endLocal", "2027-11-07T01:30")
        .containsEntry("endAt", "2027-11-07T01:30:00-05:00");

    var retitled =
        change(
            sam,
            path,
            0,
            "title",
            "Java lab",
            "timezone",
            "America/Toronto",
            "startLocal",
            "2027-11-07T00:30",
            "endLocal",
            "2027-11-07T01:30");

    assertThat(retitled.<String>read("$.item.endAt")).isEqualTo("2027-11-07T01:30:00-05:00");
    assertThat(
            jdbc.sql("select duration_minutes from calendar_items").query(Integer.class).single())
        .isEqualTo(120);
  }

  /** A start in the second of a repeated hour keeps its offset too. */
  @Test
  void equalTimesKeepTheStartsOffset() {
    var sam = sam();
    var path = saved(sam, between("America/Toronto", "2027-11-07T01:30", "2027-11-07T03:00"));
    jdbc.sql("update calendar_items set start_offset_seconds = -18000, duration_minutes = 90")
        .update();

    var retitled =
        change(
            sam,
            path,
            0,
            "title",
            "Java lab",
            "timezone",
            "America/Toronto",
            "startLocal",
            "2027-11-07T01:30",
            "endLocal",
            "2027-11-07T03:00");

    assertThat(retitled.<String>read("$.item.startAt")).isEqualTo("2027-11-07T01:30:00-05:00");
  }

  /** Acceptance 19. */
  @Test
  void aFailureWhileTheUndoIsKeptLeavesTheEventUntouched() {
    var sam = sam();
    var path = saved(sam, event());
    var before = rows();
    refuse("insert on undo_records");

    assertProblem(change(sam, path, 0, "title", "Java lab"), 500, "INTERNAL");
    assertProblem(delete(sam, path, 0), 500, "INTERNAL");

    assertThat(rows()).isEqualTo(before);
  }

  /** Acceptance 21. */
  @Test
  void aChangeSaysWhichVersionInOneStrongTag() {
    var sam = sam();
    var path = saved(sam, event());
    var change = body("title", "Java lab");

    assertProblem(sam.patch(path, change), 428, "VERSION_REQUIRED");
    assertProblem(sam.delete(path), 428, "VERSION_REQUIRED");
    for (var tag : List.of("*", "W/\"0\"", "\"0\", \"1\"", "\"x\"", "0", "", "\"-1\"", "\"\"")) {
      var headers = Map.of("If-Match", tag);
      assertProblem(sam.patch(path, change, headers), 400, "MALFORMED_REQUEST");
      assertProblem(sam.delete(path, headers), 400, "MALFORMED_REQUEST");
    }
    assertProblem(
        sam.patch(path, change, Map.of("If-Match", "\"99999999999999999999\"")),
        400,
        "MALFORMED_REQUEST");
    assertThat(item(sam, path)).containsEntry("version", 0);
  }

  /** Acceptance 22. */
  @Test
  void aDescriptionAndALocationHaveLimits() {
    var sam = sam();
    // 5,000 characters as the database counts them: faces take two of Java's.
    var longest = "\ud83d\ude00\n\t".repeat(1666) + "ab";
    assertThat(longest.codePointCount(0, longest.length())).isEqualTo(5000);
    var path = saved(sam, event("description", longest));
    assertThat(item(sam, path)).containsEntry("description", longest);

    var tooLong = event("description", longest + "c");
    assertThat(fieldErrors(save(sam, tooLong))).containsExactly("description TOO_LONG");
    assertThat(fieldErrors(change(sam, path, 0, "description", longest + "c")))
        .containsExactly("description TOO_LONG");
    assertThat(fieldErrors(save(sam, event("location", "Room 1\nFloor 2"))))
        .containsExactly("location INVALID_FORMAT");
    assertThat(fieldErrors(change(sam, path, 0, "location", "Room\u2028one")))
        .containsExactly("location INVALID_FORMAT");
    assertThat(fieldErrors(change(sam, path, 0, "location", "a".repeat(256))))
        .containsExactly("location TOO_LONG");
    assertThat(fieldErrors(change(sam, path, 0, "description", "a\u0000b")))
        .containsExactly("description INVALID_FORMAT");
    var full = change(sam, path, 0, "location", "\ud83d\ude00".repeat(255));
    assertThat(full.status()).isEqualTo(200);
  }

  @ParameterizedTest
  @ValueSource(strings = {"  one\r\ntwo\rthree\nfour  ", "one\ntwo\u2028three\u0085four"})
  void everyLineBreakIsSavedAsOneKind(String sent) {
    var sam = sam();

    var path = saved(sam, event("description", sent));

    assertThat(item(sam, path)).containsEntry("description", "one\ntwo\nthree\nfour");
  }

  @Test
  void blankTextIsSavedAsNone() {
    var sam = sam();
    var event = event("description", " \n\t ");
    event.put("location", "   ");

    var path = saved(sam, event);

    assertThat(item(sam, path)).containsEntry("description", null).containsEntry("location", null);
  }

  /** A title saved before line separators were refused must not stop other changes. */
  @Test
  void anOldTitleWithALineSeparatorDoesNotStopOtherChanges() {
    var sam = sam();
    var path = saved(sam, event());
    var old = "Java\u2028lecture";
    jdbc.sql("update calendar_items set title = ?").param(old).update();

    var changed = change(sam, path, 0, "location", "Room 1");

    assertThat(changed.status()).isEqualTo(200);
    assertThat(changed.<String>read("$.item.title")).isEqualTo(old);
    assertThat(undo(sam, token(changed)).status()).isEqualTo(204);
    assertThat(item(sam, path)).containsEntry("title", old);
    // A title that is sent is checked.
    assertThat(fieldErrors(change(sam, path, 2, "title", "Java\u2029lab")))
        .containsExactly("title INVALID_FORMAT");
    assertThat(fieldErrors(save(sam, event("title", "Java\u2028lab"))))
        .containsExactly("title INVALID_FORMAT");
  }

  /** Acceptance 23: every column is read from the database, so none can be forgotten. */
  @Test
  void undoPutsBackEveryColumn() {
    var sam = sam();
    var event = event("categoryId", categoryId(sam, "School"));
    event.put("description", "Caf\u00e9 \ud83d\ude00\nsecond line");
    event.put("location", "Room 1");
    event.put("blocksAvailability", false);
    var path = saved(sam, event);
    var before = rows().get(id(path));
    assertThat(before.keySet()).containsExactlyInAnyOrderElementsOf(columns());
    assertThat(before).doesNotContainValue(null);

    var changed =
        change(
            sam,
            path,
            0,
            "title",
            "Other",
            "timezone",
            "America/Toronto",
            "startLocal",
            "2027-11-07T01:00",
            "endLocal",
            "2027-11-07T05:00",
            "categoryId",
            null,
            "blocksAvailability",
            true,
            "description",
            null,
            "location",
            "Elsewhere");
    assertThat(undo(sam, token(changed)).status()).isEqualTo(204);

    before.put("version", 2);
    assertThat(rows().get(id(path))).isEqualTo(before);
  }

  /** Acceptance 23: a column that a later migration adds, with no change to the code. */
  @Test
  void undoPutsBackAColumnThatWasAddedLater() {
    var sam = sam();
    var path = saved(sam, event());
    jdbc.sql("alter table calendar_items add column added_later text").update();
    // Connections hold statements prepared for the old shape of the table.
    evictConnections();
    try {
      jdbc.sql("update calendar_items set added_later = 'as before'").update();
      var changed = change(sam, path, 0, "title", "Java lab");
      jdbc.sql("update calendar_items set added_later = 'changed with it'").update();

      assertThat(undo(sam, token(changed)).status()).isEqualTo(204);

      assertThat(rows().get(id(path))).containsEntry("added_later", "as before");

      var deleted = token(delete(sam, path, 2));
      assertThat(undo(sam, deleted).status()).isEqualTo(204);

      assertThat(rows().get(id(path))).containsEntry("added_later", "as before");
    } finally {
      jdbc.sql("alter table calendar_items drop column added_later").update();
      evictConnections();
    }
  }

  private List<String> columns() {
    return jdbc.sql(
            "select column_name from information_schema.columns"
                + " where table_schema = current_schema() and table_name = 'calendar_items'")
        .query(String.class)
        .list();
  }

  private void evictConnections() {
    ((HikariDataSource) dataSource).getHikariPoolMXBean().softEvictConnections();
  }
}
