package com.getshitdone;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.getshitdone.support.Browser;
import com.getshitdone.support.Http;
import com.getshitdone.support.ShiftingZone;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

/** The acceptance cases of docs/tickets/CAL-09A.md, except the upgrade, which UpgradeTest has. */
class KindsTest extends ChangeItemTest {

  private static final String VANCOUVER = "America/Vancouver";
  private static final String FARTHEST_EAST = "Pacific/Kiritimati";
  private static final String FARTHEST_WEST = "Etc/GMT+12";

  @AfterEach
  void restoreTheZone() {
    ShiftingZone.reset();
  }

  /** Acceptance 1. */
  @ParameterizedTest
  @ValueSource(strings = {FARTHEST_EAST, VANCOUVER, FARTHEST_WEST})
  void anAllDayEventIsOnItsDatesInEveryZone(String zone) {
    var sam = sam();
    var saved = save(sam, days("EVENT", "2027-01-05", "2027-01-07"));
    assertThat(saved.status()).isEqualTo(201);
    var expected = new HashMap<String, Object>();
    expected.put("itemId", saved.<String>read("$.id"));
    expected.put("occurrenceKey", "once");
    expected.put("type", "EVENT");
    expected.put("title", "Reading days");
    expected.put("categoryId", null);
    expected.put("allDay", true);
    expected.put("startDate", "2027-01-05");
    expected.put("endDate", "2027-01-07");
    for (var time : List.of("startAt", "endAt", "timezone", "startLocal", "endLocal")) {
      expected.put(time, null);
    }
    expected.put("location", null);
    expected.put("version", 0);

    assertThat(on(sam, "2027-01-04", zone)).isEmpty();
    assertThat(on(sam, "2027-01-05", zone)).containsExactly(expected);
    assertThat(on(sam, "2027-01-06", zone)).containsExactly(expected);
    assertThat(on(sam, "2027-01-07", zone)).isEmpty();
  }

  @Test
  void anAllDayItemIsSavedReadAndSavedOnlyOnce() {
    var sam = sam();
    var key = UUID.randomUUID();

    var saved = save(sam, key, days("EVENT", "2027-01-05", "2027-01-07"));
    var again = save(sam, key, days("EVENT", "2027-01-05", "2027-01-07"));

    var expected = new HashMap<String, Object>();
    expected.put("id", saved.<String>read("$.id"));
    expected.put("type", "EVENT");
    expected.put("title", "Reading days");
    expected.put("allDay", true);
    expected.put("startDate", "2027-01-05");
    expected.put("endDate", "2027-01-07");
    for (var time : List.of("timezone", "startLocal", "endLocal", "startAt", "endAt")) {
      expected.put(time, null);
    }
    expected.put("categoryId", null);
    expected.put("countsTowardWorkload", false);
    expected.put("blocksAvailability", false);
    expected.put("description", null);
    expected.put("location", null);
    expected.put("version", 0);
    assertThat(saved.<Map<String, Object>>read("$")).isEqualTo(expected);
    assertThat(again.body()).isEqualTo(saved.body());
    assertThat(sam.get(saved.header("Location")).body()).isEqualTo(saved.body());
    assertThat(count("calendar_items")).isEqualTo(1);
    assertProblem(save(sam, key, days("EVENT", "2027-01-05", "2027-01-08")), 409, "ALREADY_SAVED");
  }

  /** Acceptance 2, and the rest of the table in section 4 of the design. */
  @ParameterizedTest
  @CsvSource({
    // kind,      all day, category, counts said, blocks said, counts, blocks
    "EVENT,       false,   ,         ,            ,            false,  true",
    "EVENT,       true,    ,         ,            ,            false,  false",
    "EVENT,       true,    School,   ,            true,        true,   true",
    "EVENT,       false,   School,   ,            ,            true,   true",
    "EVENT,       false,   Personal, true,        ,            true,   true",
    "EVENT,       false,   School,   false,       false,       false,  false",
    "WORK_BLOCK,  false,   ,         ,            ,            true,   true",
    "WORK_BLOCK,  false,   ,         false,       false,       false,  true",
    "WORK_BLOCK,  false,   Personal, ,            false,       false,  true",
    "WORK_BLOCK,  false,   School,   ,            false,       true,   true",
    "FREE_BLOCK,  false,   ,         true,        false,       false,  true",
    "FREE_BLOCK,  false,   School,   true,        false,       false,  true",
    "REMINDER,    false,   ,         true,        true,        false,  false",
    "REMINDER,    false,   School,   true,        true,        false,  false",
    "REMINDER,    true,    ,         true,        true,        false,  false",
    "REMINDER,    true,    School,   true,        true,        false,  false"
  })
  void eachKindHasTheSettingsOfTheTable(
      String type,
      boolean allDay,
      String category,
      Boolean countsSaid,
      Boolean blocksSaid,
      boolean counts,
      boolean blocks) {
    var sam = sam();
    var item = allDay ? days(type, "2027-01-05", "2027-01-06") : timed(type);
    if (category != null) {
      item.put("categoryId", categoryId(sam, category));
    }
    item.put("countsTowardWorkload", countsSaid);
    item.put("blocksAvailability", blocksSaid);

    var saved = save(sam, item);

    assertThat(saved.status()).isEqualTo(201);
    assertThat(saved.<String>read("$.type")).isEqualTo(type);
    assertThat(saved.<Boolean>read("$.countsTowardWorkload")).isEqualTo(counts);
    assertThat(saved.<Boolean>read("$.blocksAvailability")).isEqualTo(blocks);
    assertThat(item(sam, saved.header("Location")))
        .containsEntry("countsTowardWorkload", counts)
        .containsEntry("blocksAvailability", blocks);
  }

  @ParameterizedTest
  @CsvSource({
    "FREE_BLOCK, false, true,  countsTowardWorkload, true,  blocksAvailability, false",
    "REMINDER,   false, false, countsTowardWorkload, true,  blocksAvailability, true",
    "WORK_BLOCK, true,  true,  blocksAvailability,   false, blocksAvailability, false"
  })
  void aChangeToAFixedSettingChangesNothing(
      String type, boolean counts, boolean blocks, String one, boolean a, String two, boolean b) {
    var sam = sam();
    var path = saved(sam, timed(type));

    var reply = change(sam, path, 0, one, a, two, b);

    assertThat(reply.status()).isEqualTo(200);
    assertThat(reply.<Object>read("$.undo")).isNull();
    assertThat(item(sam, path))
        .containsEntry("countsTowardWorkload", counts)
        .containsEntry("blocksAvailability", blocks)
        .containsEntry("version", 0);
  }

  /** Acceptance 3. A window is whole days, so another zone's midnight is used to start one. */
  @Test
  void aReminderIsInAWindowThatStartsAtItAndNotInOneThatEndsAtIt() {
    var sam = sam();
    var saved = save(sam, reminder(VANCOUVER, "2027-01-05T09:00"));
    var path = saved.header("Location");
    assertThat(saved.<Object>read("$.endAt")).isNull();
    assertThat(saved.<Object>read("$.endLocal")).isNull();
    assertThat(item(sam, path))
        .containsEntry("startAt", "2027-01-05T09:00:00-07:00")
        .containsEntry("startLocal", "2027-01-05T09:00")
        .containsEntry("timezone", VANCOUVER)
        .containsEntry("endAt", null)
        .containsEntry("endLocal", null)
        .containsEntry("allDay", false)
        .containsEntry("startDate", null);

    // 09:00 in Vancouver, at UTC-7, is the first moment of 6 January in Singapore.
    var starting = on(sam, "2027-01-06", "Asia/Singapore");
    var ending = on(sam, "2027-01-05", "Asia/Singapore");

    assertThat(ending).isEmpty();
    assertThat(starting).hasSize(1);
    assertThat(starting.getFirst())
        .containsEntry("startAt", "2027-01-06T00:00:00+08:00")
        .containsEntry("endAt", null)
        .containsEntry("startLocal", "2027-01-05T09:00")
        .containsEntry("endLocal", null)
        .containsEntry("timezone", VANCOUVER)
        .containsEntry("allDay", false);
  }

  /** The farthest apart that two zones can be. The search must still find it. */
  @Test
  void aReminderFromTheFarthestZoneIsFound() {
    var sam = sam();
    save(sam, reminder(FARTHEST_EAST, "2027-01-06T01:00"));

    assertThat(on(sam, "2027-01-04", FARTHEST_WEST)).hasSize(1);
  }

  /** Acceptance 4. */
  @Test
  void anAllDayReminderIsForOneDay() {
    var sam = sam();

    var one = save(sam, days("REMINDER", "2027-01-05", "2027-01-06"));

    assertThat(one.status()).isEqualTo(201);
    assertThat(one.<String>read("$.startDate")).isEqualTo("2027-01-05");
    assertThat(one.<String>read("$.endDate")).isEqualTo("2027-01-06");
    assertThat(one.<Object>read("$.startAt")).isNull();
    assertThat(fieldErrors(save(sam, days("REMINDER", "2027-01-05", "2027-01-07"))))
        .containsExactly("endDate OUT_OF_RANGE");
    assertThat(count("calendar_items")).isEqualTo(1);
  }

  /** Acceptance 5: every field that the kind does not have, at once. */
  @ParameterizedTest
  @CsvSource(
      delimiter = '|',
      value = {
        "EVENT      | false | startDate endDate",
        "EVENT      | true  | timezone startLocal endLocal",
        "WORK_BLOCK | false | startDate endDate",
        "WORK_BLOCK | true  | allDay startDate endDate",
        "FREE_BLOCK | false | startDate endDate",
        "FREE_BLOCK | true  | allDay startDate endDate",
        "REMINDER   | false | endLocal startDate endDate",
        "REMINDER   | true  | timezone startLocal endLocal"
      })
  void everyFieldThatAKindDoesNotHaveIsNamed(String type, boolean allDay, String extras) {
    var sam = sam();
    var item =
        allDay && !type.endsWith("BLOCK") ? days(type, "2027-01-05", "2027-01-06") : timed(type);
    if (allDay) {
      item.put("allDay", true);
    }
    var names = Arrays.asList(extras.split(" "));
    names.stream().filter(name -> !name.equals("allDay")).forEach(name -> put(item, name));

    var errors = fieldErrors(save(sam, item));

    assertThat(errors)
        .containsExactlyInAnyOrderElementsOf(
            names.stream().map(name -> name + " NOT_ALLOWED").toList());
    assertThat(count("calendar_items")).isZero();
  }

  /** Acceptance 5: every field that the kind needs, all missing at once. */
  @ParameterizedTest
  @CsvSource(
      delimiter = '|',
      value = {
        "EVENT      | false | timezone startLocal endLocal",
        "EVENT      | true  | startDate endDate",
        "WORK_BLOCK | false | timezone startLocal endLocal",
        "FREE_BLOCK | false | timezone startLocal endLocal",
        "REMINDER   | false | timezone startLocal",
        "REMINDER   | true  | startDate endDate"
      })
  void everyFieldThatAKindNeedsIsNamed(String type, boolean allDay, String needed) {
    var sam = sam();
    var item = fields("type", type, "title", "Reading days", "allDay", allDay);

    assertThat(fieldErrors(save(sam, item)))
        .containsExactlyInAnyOrderElementsOf(
            Arrays.stream(needed.split(" ")).map(name -> name + " REQUIRED").toList());
  }

  @Test
  void whatIsMissingAndWhatIsNotTakenAreReportedTogether() {
    var sam = sam();
    var block = fields("type", "WORK_BLOCK", "title", " ", "allDay", true, "startDate", "x");
    block.put("startDate", "2027-01-05");

    assertThat(fieldErrors(save(sam, block)))
        .containsExactlyInAnyOrder(
            "title REQUIRED",
            "allDay NOT_ALLOWED",
            "startDate NOT_ALLOWED",
            "timezone REQUIRED",
            "startLocal REQUIRED",
            "endLocal REQUIRED");
  }

  /** A form that sends every field may send null for those that its kind does not have. */
  @ParameterizedTest
  @ValueSource(booleans = {true, false})
  void aFieldThatIsNullIsNotSent(boolean allDay) {
    var item = allDay ? days("EVENT", "2027-01-05", "2027-01-06") : timed("REMINDER");
    for (var name : List.of("startDate", "endDate", "timezone", "startLocal", "endLocal")) {
      item.putIfAbsent(name, null);
    }

    assertThat(save(sam(), item).status()).isEqualTo(201);
  }

  @ParameterizedTest
  @CsvSource(
      delimiter = '|',
      value = {"MEETING | INVALID_FORMAT", "event   | INVALID_FORMAT", "''      | REQUIRED"})
  void anUnknownKindIsRefused(String type, String code) {
    var sam = sam();
    var path = saved(sam, timed("EVENT"));

    assertThat(fieldErrors(save(sam, event("type", type)))).containsExactly("type " + code);
    assertThat(fieldErrors(change(sam, path, 0, "type", type))).containsExactly("type " + code);
    assertThat(fieldErrors(change(sam, path, 0, "type", null))).containsExactly("type REQUIRED");
  }

  /** Acceptance 6. */
  @Test
  void anEventTurnsIntoAllDayAndBackWithAvailabilityTakenAfresh() {
    var sam = sam();
    var path = saved(sam, timed("EVENT"));

    var allDay =
        change(sam, path, 0, "allDay", true, "startDate", "2027-01-05", "endDate", "2027-01-06");

    assertThat(allDay.status()).isEqualTo(200);
    assertThat(item(sam, path))
        .containsEntry("allDay", true)
        .containsEntry("startDate", "2027-01-05")
        .containsEntry("endDate", "2027-01-06")
        .containsEntry("timezone", null)
        .containsEntry("startLocal", null)
        .containsEntry("endLocal", null)
        .containsEntry("startAt", null)
        .containsEntry("endAt", null)
        .containsEntry("blocksAvailability", false);

    var timedAgain =
        change(
            sam,
            path,
            1,
            "timezone",
            VANCOUVER,
            "startLocal",
            "2027-01-04T09:00",
            "endLocal",
            "2027-01-04T11:00");

    assertThat(timedAgain.status()).isEqualTo(200);
    assertThat(item(sam, path))
        .containsEntry("allDay", false)
        .containsEntry("startDate", null)
        .containsEntry("endDate", null)
        .containsEntry("startAt", "2027-01-04T09:00:00-07:00")
        .containsEntry("endAt", "2027-01-04T11:00:00-07:00")
        .containsEntry("blocksAvailability", true);
  }

  @Test
  void whatIsSaidAboutAvailabilityWinsAndStaysWhileTheShapeDoes() {
    var sam = sam();
    var path = saved(sam, timed("EVENT"));

    change(
        sam,
        path,
        0,
        "allDay",
        true,
        "startDate",
        "2027-01-05",
        "endDate",
        "2027-01-06",
        "blocksAvailability",
        true);
    assertThat(item(sam, path)).containsEntry("blocksAvailability", true);

    // Other dates, still all-day.
    change(sam, path, 1, "allDay", true, "startDate", "2027-01-08", "endDate", "2027-01-09");
    assertThat(item(sam, path))
        .containsEntry("startDate", "2027-01-08")
        .containsEntry("blocksAvailability", true);

    // Null asks for the answer of a new item.
    change(sam, path, 2, "blocksAvailability", null);
    assertThat(item(sam, path)).containsEntry("blocksAvailability", false);
  }

  /** Acceptance 7. */
  @Test
  void theKindAloneChangesIfTheTimesFitIt() {
    var sam = sam();
    var path = saved(sam, timed("EVENT"));

    var block = change(sam, path, 0, "type", "WORK_BLOCK");

    assertThat(block.status()).isEqualTo(200);
    var after = item(sam, path);
    assertThat(after)
        .containsEntry("type", "WORK_BLOCK")
        .containsEntry("startLocal", "2027-01-04T09:00")
        .containsEntry("endLocal", "2027-01-04T11:00")
        .containsEntry("countsTowardWorkload", true)
        .containsEntry("version", 1);

    assertThat(fieldErrors(change(sam, path, 1, "type", "REMINDER")))
        .containsExactly("type NOT_ALLOWED");
    assertThat(item(sam, path)).isEqualTo(after);
  }

  @ParameterizedTest
  @CsvSource({
    // from,      all day, days, to,        fits
    "EVENT,       false,   0,    FREE_BLOCK, true",
    "FREE_BLOCK,  false,   0,    EVENT,      true",
    "WORK_BLOCK,  false,   0,    REMINDER,   false",
    "REMINDER,    false,   0,    EVENT,      false",
    "REMINDER,    false,   0,    WORK_BLOCK, false",
    "EVENT,       true,    1,    REMINDER,   true",
    "EVENT,       true,    2,    REMINDER,   false",
    "EVENT,       true,    1,    WORK_BLOCK, false",
    "EVENT,       true,    1,    FREE_BLOCK, false",
    "REMINDER,    true,    1,    EVENT,      true",
    "REMINDER,    true,    1,    FREE_BLOCK, false"
  })
  void eachChangeOfKindFitsOrIsRefused(
      String from, boolean allDay, int length, String to, boolean fits) {
    var sam = sam();
    var first = LocalDate.parse("2027-01-05");
    var path =
        saved(
            sam,
            allDay ? days(from, first.toString(), first.plusDays(length).toString()) : timed(from));

    var reply = change(sam, path, 0, "type", to);

    if (fits) {
      assertThat(reply.status()).isEqualTo(200);
      assertThat(item(sam, path)).containsEntry("type", to).containsEntry("allDay", allDay);
    } else {
      assertThat(fieldErrors(reply)).containsExactly("type NOT_ALLOWED");
      assertThat(item(sam, path)).containsEntry("type", from).containsEntry("version", 0);
    }
  }

  /** Sending the saved times again does not carry them into a kind that cannot have them. */
  @Test
  void theSavedTimesSentWithAnotherKindAreCheckedForThatKind() {
    var sam = sam();
    var path = saved(sam, timed("EVENT"));

    var reply =
        change(
            sam,
            path,
            0,
            "type",
            "REMINDER",
            "timezone",
            VANCOUVER,
            "startLocal",
            "2027-01-04T09:00",
            "endLocal",
            "2027-01-04T11:00");

    assertThat(fieldErrors(reply)).containsExactly("endLocal NOT_ALLOWED");
  }

  @Test
  void theWorkloadIsTakenAfreshWhenTheKindChanges() {
    var sam = sam();
    var item = timed("EVENT");
    item.put("categoryId", categoryId(sam, "School"));
    item.put("countsTowardWorkload", false);
    var path = saved(sam, item);

    // Nothing that is a reason: it stays as said.
    change(sam, path, 0, "title", "Lab");
    assertThat(item(sam, path)).containsEntry("countsTowardWorkload", false);

    // The category's.
    change(sam, path, 1, "type", "WORK_BLOCK");
    assertThat(item(sam, path)).containsEntry("countsTowardWorkload", true);

    change(sam, path, 2, "type", "FREE_BLOCK");
    assertThat(item(sam, path)).containsEntry("countsTowardWorkload", false);

    // Stated in the same change.
    change(sam, path, 3, "type", "EVENT", "countsTowardWorkload", false);
    assertThat(item(sam, path)).containsEntry("countsTowardWorkload", false);
  }

  @Test
  void theKindsOwnWorkloadIsUsedWithoutACategory() {
    var sam = sam();
    var path = saved(sam, timed("WORK_BLOCK"));

    change(sam, path, 0, "type", "EVENT");
    assertThat(item(sam, path)).containsEntry("countsTowardWorkload", false);

    change(sam, path, 1, "type", "WORK_BLOCK");
    assertThat(item(sam, path)).containsEntry("countsTowardWorkload", true);
  }

  @Test
  void aReminderThatBecomesAnEventBlocksAgain() {
    var sam = sam();
    var path = saved(sam, timed("REMINDER"));

    var reply =
        change(
            sam,
            path,
            0,
            "type",
            "EVENT",
            "timezone",
            VANCOUVER,
            "startLocal",
            "2027-01-04T09:00",
            "endLocal",
            "2027-01-04T10:00");

    assertThat(reply.status()).isEqualTo(200);
    assertThat(item(sam, path))
        .containsEntry("type", "EVENT")
        .containsEntry("blocksAvailability", true)
        .containsEntry("endLocal", "2027-01-04T10:00");
  }

  /** Sending any field that says when replaces all six, so the rest read as omitted. */
  @Test
  void oneFieldOfAnAllDayItemReplacesThemAll() {
    var sam = sam();
    var path = saved(sam, days("EVENT", "2027-01-05", "2027-01-07"));

    assertThat(fieldErrors(change(sam, path, 0, "endDate", "2027-01-08")))
        .containsExactlyInAnyOrder(
            "endDate NOT_ALLOWED", "timezone REQUIRED", "startLocal REQUIRED", "endLocal REQUIRED");
    assertThat(fieldErrors(change(sam, path, 0, "allDay", true)))
        .containsExactlyInAnyOrder("startDate REQUIRED", "endDate REQUIRED");
  }

  @Test
  void theSavedDatesSentAgainChangeNothing() {
    var sam = sam();
    var path = saved(sam, days("EVENT", "2027-01-05", "2027-01-07"));

    var reply =
        change(sam, path, 0, "allDay", true, "startDate", "2027-01-05", "endDate", "2027-01-07");

    assertThat(reply.status()).isEqualTo(200);
    assertThat(reply.<Object>read("$.undo")).isNull();
    assertThat(item(sam, path)).containsEntry("version", 0);
  }

  /** As for an event: the clock rules may since have skipped the saved time. */
  @Test
  void aReminderWhoseTimeIsNowSkippedCanStillBeRenamed() {
    ShiftingZone.reset();
    var sam = sam();
    var path = saved(sam, reminder(ShiftingZone.ID, "2027-01-04T09:00"));
    ShiftingZone.goForwardAt(LocalDateTime.of(2027, 1, 4, 8, 30));

    var reply =
        change(
            sam,
            path,
            0,
            "title",
            "Renamed",
            "timezone",
            ShiftingZone.ID,
            "startLocal",
            "2027-01-04T09:00");

    assertThat(reply.status()).isEqualTo(200);
    assertThat(item(sam, path))
        .containsEntry("title", "Renamed")
        .containsEntry("startLocal", "2027-01-04T09:00");
  }

  /** Acceptance 8. */
  @Test
  void oneChangeToAnAllDayReminderIsUndoneCompletely() {
    var sam = sam();
    var item = timed("EVENT");
    item.put("categoryId", categoryId(sam, "School"));
    item.put("description", "Bring the slides");
    var path = saved(sam, item);
    var before = rows();

    var changed =
        change(
            sam,
            path,
            0,
            "type",
            "REMINDER",
            "allDay",
            true,
            "startDate",
            "2027-01-05",
            "endDate",
            "2027-01-06");

    assertThat(item(sam, path))
        .containsEntry("type", "REMINDER")
        .containsEntry("allDay", true)
        .containsEntry("countsTowardWorkload", false)
        .containsEntry("blocksAvailability", false);
    assertThat(undo(sam, token(changed)).status()).isEqualTo(204);
    before.get(id(path)).put("version", 2);
    assertThat(rows()).isEqualTo(before);
  }

  @ParameterizedTest
  @ValueSource(booleans = {true, false})
  void aDeletedAllDayItemOrReminderComesBackAsItWas(boolean allDay) {
    var sam = sam();
    var path = saved(sam, allDay ? days("EVENT", "2027-01-05", "2027-01-07") : timed("REMINDER"));
    var before = rows();
    var read = item(sam, path);

    var deleted = delete(sam, path, 0);

    assertThat(undo(sam, token(deleted)).status()).isEqualTo(204);
    before.get(id(path)).put("version", 1);
    assertThat(rows()).isEqualTo(before);
    read.put("version", 1);
    assertThat(item(sam, path)).isEqualTo(read);
  }

  /** Acceptance 9. The titles would put them the other way round. */
  @ParameterizedTest
  @ValueSource(strings = {VANCOUVER, FARTHEST_EAST})
  void anAllDayItemComesBeforeWhateverHasATimeOnItsFirstDay(String zone) {
    var sam = sam();
    var event = between(zone, "2027-01-05T00:00", "2027-01-05T01:00");
    event.put("title", "a event");
    save(sam, event);
    var reminder = reminder(zone, "2027-01-05T00:00");
    reminder.put("title", "b reminder");
    save(sam, reminder);
    var allDay = days("EVENT", "2027-01-05", "2027-01-06");
    allDay.put("title", "z all day");
    save(sam, allDay);
    var overnight = between(zone, "2027-01-04T23:00", "2027-01-05T01:00");
    overnight.put("title", "y from the day before");
    save(sam, overnight);

    assertThat(on(sam, "2027-01-05", zone))
        .extracting(o -> o.get("title"))
        .containsExactly("y from the day before", "z all day", "b reminder", "a event");
  }

  @Test
  void allDayItemsAreOrderedByStartThenEndThenTitle() {
    var sam = sam();
    for (var item :
        List.of(
            List.of("b longer", "2027-01-05", "2027-01-08"),
            List.of("c", "2027-01-05", "2027-01-06"),
            List.of("B", "2027-01-05", "2027-01-06"),
            List.of("a later", "2027-01-06", "2027-01-07"))) {
      var allDay = days("EVENT", item.get(1), item.get(2));
      allDay.put("title", item.get(0));
      save(sam, allDay);
    }

    assertThat(read(sam, "2027-01-04", "2027-01-11", VANCOUVER))
        .extracting(o -> o.get("title"))
        .containsExactly("B", "c", "b longer", "a later");
  }

  /** Acceptance 10. */
  @Test
  void aLongAllDayEventIsInAWeekInItsMiddle() {
    var sam = sam();
    // Sixty days.
    save(sam, days("EVENT", "2027-01-01", "2027-03-02"));

    assertThat(read(sam, "2027-02-01", "2027-02-08", VANCOUVER)).hasSize(1);
    assertThat(on(sam, "2027-03-01", VANCOUVER)).hasSize(1);
    assertThat(on(sam, "2027-03-02", VANCOUVER)).isEmpty();
    assertThat(on(sam, "2026-12-31", VANCOUVER)).isEmpty();
  }

  /** Acceptance 11. */
  @ParameterizedTest
  @CsvSource(
      delimiter = '|',
      value = {
        "EVENT    | false | timezone = null",
        "EVENT    | false | start_offset_seconds = null",
        "EVENT    | false | duration_minutes = 0",
        "EVENT    | false | duration_minutes = -60",
        "EVENT    | false | all_day = true",
        "EVENT    | false | type = 'REMINDER'",
        "REMINDER | false | duration_minutes = 30",
        "REMINDER | false | type = 'EVENT'",
        "REMINDER | false | timezone = null",
        "EVENT    | true  | start_local = start_local + interval '1 hour'",
        "EVENT    | true  | timezone = 'UTC'",
        "EVENT    | true  | start_offset_seconds = 0",
        "EVENT    | true  | duration_minutes = 1500",
        "EVENT    | true  | duration_minutes = 0",
        "EVENT    | true  | duration_minutes = -1440",
        "EVENT    | true  | type = 'WORK_BLOCK'",
        "EVENT    | true  | type = 'FREE_BLOCK'",
        "EVENT    | true  | all_day = false",
        "REMINDER | true  | duration_minutes = 2880"
      })
  void theDatabaseRefusesARowOfNoShape(String type, boolean allDay, String change) {
    save(sam(), allDay ? days(type, "2027-01-05", "2027-01-06") : timed(type));

    assertThatThrownBy(() -> jdbc.sql("update calendar_items set " + change).update())
        .hasMessageContaining("calendar_items_shape");
  }

  @Test
  void theDatabaseRefusesAnUnknownKind() {
    save(sam(), timed("EVENT"));

    assertThatThrownBy(() -> jdbc.sql("update calendar_items set type = 'TASK'").update())
        .hasMessageContaining("calendar_items_type");
  }

  /** Acceptance 13. */
  @Test
  void theDatesStayWhenClockRulesChange() {
    ShiftingZone.reset();
    var sam = sam();
    var path = saved(sam, days("EVENT", "2027-01-05", "2027-01-06"));
    var item = item(sam, path);
    var day = on(sam, "2027-01-05", ShiftingZone.ID);
    assertThat(day).hasSize(1);

    ShiftingZone.goForwardAt(LocalDateTime.of(2027, 1, 4, 23, 30));

    assertThat(item(sam, path)).isEqualTo(item);
    assertThat(on(sam, "2027-01-05", ShiftingZone.ID)).isEqualTo(day);
    assertThat(on(sam, "2027-01-04", ShiftingZone.ID)).isEmpty();
    assertThat(on(sam, "2027-01-06", ShiftingZone.ID)).isEmpty();
  }

  /** Acceptance 14, and the edges around it. */
  @ParameterizedTest
  @CsvSource(
      delimiter = '|',
      value = {
        "1999-12-31 | 2000-01-02 | startDate OUT_OF_RANGE",
        "2101-01-01 | 2101-01-02 | startDate OUT_OF_RANGE, endDate OUT_OF_RANGE",
        "2100-12-31 | 2101-01-02 | endDate OUT_OF_RANGE",
        "2027-01-05 | 2027-01-05 | endDate NOT_AFTER_START",
        "2027-01-05 | 2027-01-04 | endDate NOT_AFTER_START",
        "''         | ''         | startDate REQUIRED, endDate REQUIRED"
      })
  void datesThatCannotBeAreRefused(String start, String end, String errors) {
    var sam = sam();

    assertThat(fieldErrors(save(sam, days("EVENT", start, end))))
        .containsExactlyInAnyOrder(errors.split(", "));
  }

  @ParameterizedTest
  @CsvSource({"2000-01-01, 2000-01-02", "2100-12-31, 2101-01-01", "2000-01-01, 2101-01-01"})
  void theFirstAndLastDaysAreAllowed(String start, String end) {
    var sam = sam();

    var saved = save(sam, days("EVENT", start, end));

    assertThat(saved.status()).isEqualTo(201);
    assertThat(saved.<String>read("$.startDate")).isEqualTo(start);
    assertThat(saved.<String>read("$.endDate")).isEqualTo(end);
  }

  @ParameterizedTest
  @ValueSource(strings = {"2027-02-30", "2027-1-5", "+12027-01-05", "2027-01-05T00:00", "tomorrow"})
  void aDateThatCannotBeReadIsMalformed(String date) {
    var sam = sam();
    var path = saved(sam, days("EVENT", "2027-01-05", "2027-01-06"));

    assertProblem(save(sam, days("EVENT", date, "2027-03-05")), 400, "MALFORMED_REQUEST");
    assertProblem(save(sam, days("EVENT", "2027-01-05", date)), 400, "MALFORMED_REQUEST");
    assertProblem(change(sam, path, 0, "startDate", date), 400, "MALFORMED_REQUEST");
    assertProblem(change(sam, path, 0, "endDate", date), 400, "MALFORMED_REQUEST");
  }

  private static Map<String, Object> fields(Object... pairs) {
    var fields = new LinkedHashMap<String, Object>();
    for (var i = 0; i < pairs.length; i += 2) {
      fields.put((String) pairs[i], pairs[i + 1]);
    }
    return fields;
  }

  /** A good new item of the kind, at a time on Monday 4 January 2027. */
  private static Map<String, Object> timed(String type) {
    var item =
        type.equals("REMINDER") ? reminder(VANCOUVER, "2027-01-04T09:00") : event("type", type);
    item.put("type", type);
    return item;
  }

  private static Map<String, Object> reminder(String zone, String at) {
    return fields("type", "REMINDER", "title", "Call home", "timezone", zone, "startLocal", at);
  }

  private static Map<String, Object> days(String type, String start, String end) {
    var item = days(type);
    item.put("startDate", start);
    item.put("endDate", end);
    return item;
  }

  /** An all-day item without its dates. */
  private static Map<String, Object> days(String type) {
    return fields("type", type, "title", "Reading days", "allDay", true);
  }

  /** Puts a value that would be good in a kind that has the field. */
  private static void put(Map<String, Object> item, String field) {
    item.put(
        field,
        switch (field) {
          case "startDate" -> "2027-01-05";
          case "endDate" -> "2027-01-06";
          case "timezone" -> VANCOUVER;
          case "startLocal" -> "2027-01-04T09:00";
          case "endLocal" -> "2027-01-04T11:00";
          default -> throw new IllegalArgumentException(field);
        });
  }

  private static List<Map<String, Object>> read(
      Browser browser, String from, String to, String zone) {
    Http.Reply reply =
        browser.get(
            "/api/v1/occurrences?from=" + from + "&to=" + to + "&zone=" + zone.replace("+", "%2B"));
    assertThat(reply.status()).isEqualTo(200);
    return new ArrayList<>(reply.<List<Map<String, Object>>>read("$"));
  }

  private static List<Map<String, Object>> on(Browser browser, String date, String zone) {
    return read(browser, date, LocalDate.parse(date).plusDays(1).toString(), zone);
  }
}
