package com.getshitdone;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.getshitdone.support.Http;
import com.getshitdone.support.ShiftingZone;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TimeZone;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/**
 * What is saved and read back: acceptance 1, 2, 8 to 14, 16, 18 and 19 of docs/tickets/CAL-01A.md.
 * SaveOnceTest has the others.
 */
class EventTest extends ItemTest {

  /** Acceptance 1 and 2. */
  @Test
  void theContractsExampleIsSavedAndReadBack() {
    var sam = sam();
    var school = categoryId(sam, "School");

    var saved = save(sam, event("categoryId", school));

    assertThat(saved.status()).isEqualTo(201);
    var id = saved.<String>read("$.id");
    assertThat(saved.header("Location")).isEqualTo(ITEMS + "/" + id);
    assertThat(saved.header("ETag")).isEqualTo("\"0\"");
    var expected = new HashMap<String, Object>(event("categoryId", school));
    expected.put("id", id);
    expected.put("allDay", false);
    expected.put("startDate", null);
    expected.put("endDate", null);
    expected.put("startAt", "2027-01-04T09:00:00-07:00");
    expected.put("endAt", "2027-01-04T11:00:00-07:00");
    expected.put("countsTowardWorkload", true);
    expected.put("blocksAvailability", true);
    expected.put("description", null);
    expected.put("location", null);
    expected.put("version", 0);
    assertThat(saved.<Map<String, Object>>read("$")).isEqualTo(expected);

    var read = sam.get(saved.header("Location"));

    assertThat(read.status()).isEqualTo(200);
    assertThat(read.body()).isEqualTo(saved.body());
    assertThat(read.header("ETag")).isEqualTo(saved.header("ETag"));
  }

  @Test
  void theTitleIsTrimmedAndNoCategoryIsAnswered() {
    var sam = sam();

    var saved = save(sam, event("title", "  Java lecture \u2003"));

    assertThat(saved.status()).isEqualTo(201);
    assertThat(saved.<String>read("$.title")).isEqualTo("Java lecture");
    assertThat(saved.<Map<String, Object>>read("$")).containsEntry("categoryId", null);
    assertThat(saved.<Boolean>read("$.countsTowardWorkload")).isFalse();
  }

  @ParameterizedTest
  @CsvSource({
    "School,   ,      true",
    "School,   false, false",
    "Personal, ,      false",
    "Personal, true,  true",
    ",         ,      false",
    ",         true,  true"
  })
  void workloadIsWhatWasSaidElseTheCategorysSetting(String category, Boolean said, boolean counts) {
    var sam = sam();
    var event = event("countsTowardWorkload", said);
    if (category != null) {
      event.put("categoryId", categoryId(sam, category));
    }

    var saved = save(sam, event);

    assertThat(saved.status()).isEqualTo(201);
    assertThat(sam.get(saved.header("Location")).<Boolean>read("$.countsTowardWorkload"))
        .isEqualTo(counts);
  }

  @Test
  void changingACategoryLaterLeavesSavedEventsAsTheyWere() {
    var sam = sam();
    var school = categoryId(sam, "School");
    var saved = save(sam, event("categoryId", school));

    assertThat(sam.patch(CATEGORIES + "/" + school, "{\"countsTowardWorkload\":false}").status())
        .isEqualTo(200);

    var read = sam.get(saved.header("Location"));
    assertThat(read.<Boolean>read("$.countsTowardWorkload")).isTrue();
    assertThat(read.header("ETag")).isEqualTo(saved.header("ETag"));
  }

  /** Acceptance 8, reading. */
  @Test
  void anotherPersonsEventLooksExactlyLikeAMissingOne() {
    var sam = sam();
    var ana = ana();
    var sams = save(sam, event()).header("Location");

    var foreign = ana.get(sams);
    var missing = ana.get(ITEMS + "/" + UUID.randomUUID());

    assertProblem(foreign, 404, "NOT_FOUND");
    assertThat(withoutRequestId(foreign)).isEqualTo(withoutRequestId(missing));
    assertThat(foreign.header("ETag")).isNull();
    assertThat(sam.get(sams).status()).isEqualTo(200);
  }

  @Test
  void anIdThatIsNotAUuidIsMalformed() {
    assertProblem(sam().get(ITEMS + "/not-a-uuid"), 400, "MALFORMED_REQUEST");
  }

  /** Acceptance 9. */
  @Test
  void anotherPersonsCategoryAMissingOneAndADeletedOneLookTheSame() {
    var sam = sam();
    var ana = ana();
    var deleted = categoryId(ana, "Health");
    assertThat(ana.delete(CATEGORIES + "/" + deleted).status()).isEqualTo(200);

    var replies =
        List.of(categoryId(sam, "School"), UUID.randomUUID().toString(), deleted).stream()
            .map(category -> save(ana, event("categoryId", category)))
            .toList();

    for (var reply : replies) {
      assertThat(fieldErrors(reply)).containsExactly("categoryId UNKNOWN");
      assertThat(withoutRequestId(reply)).isEqualTo(withoutRequestId(replies.getFirst()));
    }
    assertThat(count("calendar_items")).isZero();
    assertThat(count("item_requests")).isZero();
  }

  /** The category is looked up before the rules, as in Architecture section 4. */
  @Test
  void anUnknownCategoryIsReportedBeforeOtherFields() {
    var event = event("categoryId", UUID.randomUUID().toString());
    event.put("title", "");

    assertThat(fieldErrors(save(sam(), event))).containsExactly("categoryId UNKNOWN");
  }

  /** Acceptance 10. */
  @ParameterizedTest
  @CsvSource({
    "startLocal, 2027-03-14T02:30, 2027-03-14T04:00",
    "endLocal,   2027-03-14T01:00, 2027-03-14T02:30"
  })
  void aSkippedTimeIsRefusedWithOneThatExists(String field, String start, String end) {
    var sam = sam();

    var reply = save(sam, between("America/Toronto", start, end));

    assertThat(fieldErrors(reply)).containsExactly(field + " TIME_DOES_NOT_EXIST");
    assertThat(reply.<String>read("$.fieldErrors[0].suggestion")).isEqualTo("2027-03-14T03:30");
    assertThat(reply.<String>read("$.fieldErrors[0].message")).isNotBlank();
    assertThat(count("calendar_items")).isZero();
  }

  @Test
  void otherFieldErrorsHaveNoSuggestion() {
    var reply = save(sam(), event("title", ""));

    assertThat(reply.<Map<String, Object>>read("$.fieldErrors[0]"))
        .containsOnlyKeys("field", "code", "message");
  }

  /** Acceptance 11. */
  @Test
  void aRepeatedHourMeansTheEarlierOne() {
    var sam = sam();

    var saved = save(sam, between("America/Toronto", "2027-11-07T00:30", "2027-11-07T01:30"));

    assertThat(saved.status()).isEqualTo(201);
    assertThat(saved.<String>read("$.startAt")).isEqualTo("2027-11-07T00:30:00-04:00");
    assertThat(saved.<String>read("$.endAt")).isEqualTo("2027-11-07T01:30:00-04:00");
    assertThat(saved.<String>read("$.endLocal")).isEqualTo("2027-11-07T01:30");
    assertThat(storedMinutes()).isEqualTo(60);
    assertThat(sam.get(saved.header("Location")).body()).isEqualTo(saved.body());
  }

  /** The end is kept as elapsed time, so the night the clocks go back is an hour longer. */
  @Test
  void anEventAcrossAClockChangeKeepsItsElapsedTime() {
    var sam = sam();

    var saved = save(sam, between("America/Toronto", "2027-11-06T23:00", "2027-11-07T03:00"));

    assertThat(storedMinutes()).isEqualTo(300);
    assertThat(saved.<String>read("$.endLocal")).isEqualTo("2027-11-07T03:00");
    assertThat(saved.<String>read("$.endAt")).isEqualTo("2027-11-07T03:00:00-05:00");
  }

  /** Acceptance 12. */
  @ParameterizedTest
  @CsvSource({"2027-01-04T09:00", "2027-01-04T08:59", "2027-01-03T23:00"})
  void theEndMustBeAfterTheStart(String end) {
    var reply = save(sam(), event("endLocal", end));

    assertThat(fieldErrors(reply)).containsExactly("endLocal NOT_AFTER_START");
    assertThat(count("calendar_items")).isZero();
  }

  /** Acceptance 13. */
  @Test
  void everyBadFieldIsNamedAtOnce() {
    var event = between("+02:00", "1999-01-04T09:00", "2027-01-04T11:00:30");
    event.put("title", "a".repeat(256));
    var sam = sam();

    var reply = save(sam, event);

    assertThat(fieldErrors(reply))
        .containsExactlyInAnyOrder(
            "title TOO_LONG",
            "timezone INVALID_FORMAT",
            "startLocal OUT_OF_RANGE",
            "endLocal INVALID_FORMAT");
    assertThat(count("calendar_items")).isZero();
  }

  @Test
  void everyMissingFieldIsRequired() {
    var sam = sam();

    var nothing = save(sam, Map.of());

    assertThat(fieldErrors(nothing))
        .containsExactlyInAnyOrder(
            "type REQUIRED",
            "title REQUIRED",
            "timezone REQUIRED",
            "startLocal REQUIRED",
            "endLocal REQUIRED");
    assertThat(fieldErrors(save(sam, event("startLocal", ""))))
        .containsExactly("startLocal REQUIRED");
    assertThat(fieldErrors(save(sam, event("type", "TASK"))))
        .containsExactly("type INVALID_FORMAT");
    assertThat(count("calendar_items")).isZero();
  }

  @ParameterizedTest
  @CsvSource({
    "startLocal, banana",
    "startLocal, 2027-01-04T09:00:00-07:00",
    "endLocal,   2027-01-04T11:00Z",
    "endLocal,   2027-02-30T11:00",
    "categoryId, banana",
    "categoryId, 1-1-1-1-1",
    "categoryId, ''"
  })
  void unreadableTextIsMalformed(String field, String value) {
    var reply = save(sam(), event(field, value));

    assertProblem(reply, 400, "MALFORMED_REQUEST");
    assertThat(count("calendar_items")).isZero();
  }

  @Test
  void zeroSecondsAreAWholeMinute() {
    var saved = save(sam(), event("startLocal", "2027-01-04T09:00:00"));

    assertThat(saved.status()).isEqualTo(201);
    assertThat(saved.<String>read("$.startLocal")).isEqualTo("2027-01-04T09:00");
  }

  /** Acceptance 14. */
  @Test
  void deletingACategoryKeepsItsEventsWithoutIt() {
    var sam = sam();
    var school = categoryId(sam, "School");
    var inSchool = save(sam, event("categoryId", school));
    var atWork = save(sam, event("categoryId", categoryId(sam, "Work")));

    assertThat(sam.delete(CATEGORIES + "/" + school).status()).isEqualTo(200);

    var after = sam.get(inSchool.header("Location"));
    assertThat(after.status()).isEqualTo(200);
    Map<String, Object> expected = inSchool.read("$");
    expected.put("categoryId", null);
    expected.put("version", 1);
    assertThat(after.<Map<String, Object>>read("$")).isEqualTo(expected);
    assertThat(after.<Boolean>read("$.countsTowardWorkload")).isTrue();
    assertThat(after.header("ETag")).isEqualTo("\"1\"");
    var other = sam.get(atWork.header("Location"));
    assertThat(other.body()).isEqualTo(atWork.body());
    assertThat(other.header("ETag")).isEqualTo("\"0\"");
  }

  /** Acceptance 16. */
  @Test
  void aStoredTimeStaysWhenTheZonesRulesChange() {
    ShiftingZone.reset();
    var sam = sam();
    var saved = save(sam, between(ShiftingZone.ID, "2027-01-04T09:00", "2027-01-04T11:00"));
    assertThat(saved.<String>read("$.startAt")).isEqualTo("2027-01-04T09:00:00-08:00");

    ShiftingZone.moveToUtcMinus7();
    var moved = sam.get(saved.header("Location"));

    assertThat(moved.<String>read("$.startLocal")).isEqualTo("2027-01-04T09:00");
    assertThat(moved.<String>read("$.endLocal")).isEqualTo("2027-01-04T11:00");
    assertThat(moved.<String>read("$.startAt")).isEqualTo("2027-01-04T09:00:00-07:00");
    assertThat(moved.<String>read("$.endAt")).isEqualTo("2027-01-04T11:00:00-07:00");

    // The clocks now jump during the event. It ends later on the clock, and lasts as long.
    ShiftingZone.goForwardAt(LocalDateTime.of(2027, 1, 4, 10, 0));
    var across = sam.get(saved.header("Location"));

    assertThat(across.<String>read("$.startAt")).isEqualTo("2027-01-04T09:00:00-08:00");
    assertThat(across.<String>read("$.endAt")).isEqualTo("2027-01-04T12:00:00-07:00");
    assertThat(across.<String>read("$.endLocal")).isEqualTo("2027-01-04T12:00");

    // The start is now skipped. It is shown moved forward, and the stored reading is kept.
    ShiftingZone.goForwardAt(LocalDateTime.of(2027, 1, 4, 8, 30));
    var skipped = sam.get(saved.header("Location"));

    assertThat(skipped.status()).isEqualTo(200);
    assertThat(skipped.<String>read("$.startLocal")).isEqualTo("2027-01-04T09:00");
    assertThat(skipped.<String>read("$.startAt")).isEqualTo("2027-01-04T10:00:00-07:00");
    assertThat(skipped.<String>read("$.endAt")).isEqualTo("2027-01-04T12:00:00-07:00");
  }

  /** The server's own zone must not move a stored time, even one that it skips. */
  @Test
  void theServersZoneDoesNotChangeAStoredTime() {
    var sam = sam();
    var before = TimeZone.getDefault();
    try {
      TimeZone.setDefault(TimeZone.getTimeZone("America/Toronto"));

      var saved = save(sam, between("America/Vancouver", "2027-03-14T02:30", "2027-03-14T04:00"));

      assertThat(saved.status()).isEqualTo(201);
      assertThat(
              jdbc.sql("select to_char(start_local, 'YYYY-MM-DD HH24:MI') from calendar_items")
                  .query(String.class)
                  .single())
          .isEqualTo("2027-03-14 02:30");
      var read = sam.get(saved.header("Location"));
      assertThat(read.<String>read("$.startLocal")).isEqualTo("2027-03-14T02:30");
      assertThat(read.<String>read("$.startAt")).isEqualTo("2027-03-14T02:30:00-07:00");
    } finally {
      TimeZone.setDefault(before);
    }
  }

  /** Acceptance 18. */
  @Test
  void overlappingEventsAreBothSaved() {
    var sam = sam();

    assertThat(save(sam, event()).status()).isEqualTo(201);
    var overlapping = between("America/Vancouver", "2027-01-04T10:00", "2027-01-04T12:00");
    assertThat(save(sam, overlapping).status()).isEqualTo(201);

    assertThat(count("calendar_items")).isEqualTo(2);
  }

  /** Acceptance 19. */
  @Test
  void savingNeedsALoginATokenAndAKey() {
    var sam = sam();
    var body = Http.json(event());

    var anonymous = http.csrfHeaders();
    anonymous.put("Idempotency-Key", UUID.randomUUID().toString());
    assertProblem(http.send("POST", ITEMS, anonymous, body), 401, "UNAUTHENTICATED");
    assertProblem(http.get(ITEMS + "/" + UUID.randomUUID()), 401, "UNAUTHENTICATED");

    var noToken = headersWith(sam, UUID.randomUUID());
    noToken.remove("X-XSRF-TOKEN");
    assertProblem(http.send("POST", ITEMS, noToken, body), 403, "CSRF_INVALID");

    assertProblem(sam.post(ITEMS, body), 400, "MALFORMED_REQUEST");
    for (var key : List.of("banana", "1-1-1-1-1", "")) {
      var reply = sam.post(ITEMS, body, Map.of("Idempotency-Key", key));
      assertProblem(reply, 400, "MALFORMED_REQUEST");
    }
    assertThat(count("calendar_items")).isZero();
    assertThat(count("item_requests")).isZero();
  }

  /** The last line of defence, should the code ever attach the wrong category. */
  @Test
  void theDatabaseRefusesAnotherPersonsCategory() {
    var sam = sam();
    var ana = ana();
    save(sam, event("categoryId", categoryId(sam, "School")));
    var anas = UUID.fromString(categoryId(ana, "School"));

    assertThatThrownBy(
            () -> jdbc.sql("update calendar_items set category_id = ?").param(anas).update())
        .hasMessageContaining("calendar_items_category_fkey");
  }

  @ParameterizedTest
  @CsvSource(
      delimiter = '|',
      value = {
        "title = ''                 | calendar_items_title_length",
        "title = '  '               | calendar_items_title_length",
        "title = repeat('a', 256)   | calendar_items_title_length",
        "duration_minutes = 0       | calendar_items_shape"
      })
  void theDatabaseRefusesWhatTheRulesWould(String change, String constraint) {
    save(sam(), event());

    assertThatThrownBy(() -> jdbc.sql("update calendar_items set " + change).update())
        .hasMessageContaining(constraint);
  }

  /** Account deletion removes the person's rows, though items refer to categories. */
  @Test
  void deletingAnAccountRemovesItsEventsAndKeys() {
    var sam = sam();
    save(sam, event("categoryId", categoryId(sam, "School")));

    jdbc.sql("delete from users").update();

    assertThat(count("calendar_items")).isZero();
    assertThat(count("item_requests")).isZero();
    assertThat(count("categories")).isZero();
  }

  private int storedMinutes() {
    return jdbc.sql("select duration_minutes from calendar_items").query(Integer.class).single();
  }
}
