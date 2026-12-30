package com.getshitdone;

import static org.assertj.core.api.Assertions.assertThat;

import com.getshitdone.calendar.application.ItemRepository;
import com.getshitdone.shared.OwnerId;
import com.getshitdone.support.Browser;
import com.getshitdone.support.Http;
import jakarta.persistence.EntityManager;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TimeZone;
import java.util.UUID;
import org.hibernate.Session;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** The acceptance cases of docs/tickets/CAL-02A.md. */
class OccurrenceTest extends ItemTest {

  private static final String OCCURRENCES = "/api/v1/occurrences";
  private static final String VANCOUVER = "America/Vancouver";
  private static final String TORONTO = "America/Toronto";
  private static final String FARTHEST_EAST = "Pacific/Kiritimati";
  private static final String FARTHEST_WEST = "Etc/GMT+12";

  @Autowired private ItemRepository items;
  @Autowired private PlatformTransactionManager transactions;
  @Autowired private EntityManager entities;

  /** Acceptance 1. */
  @Test
  void theLectureAppearsOnceInItsWeek() {
    var sam = sam();
    var school = categoryId(sam, "School");
    var id = save(sam, event("categoryId", school)).<String>read("$.id");

    var reply = week(sam, VANCOUVER);

    assertThat(reply.status()).isEqualTo(200);
    var expected = new HashMap<String, Object>();
    expected.put("itemId", id);
    expected.put("occurrenceKey", "once");
    expected.put("type", "EVENT");
    expected.put("title", "Java lecture");
    expected.put("categoryId", school);
    expected.put("allDay", false);
    expected.put("startDate", null);
    expected.put("endDate", null);
    expected.put("startAt", "2027-01-04T09:00:00-07:00");
    expected.put("endAt", "2027-01-04T11:00:00-07:00");
    expected.put("timezone", VANCOUVER);
    expected.put("startLocal", "2027-01-04T09:00");
    expected.put("endLocal", "2027-01-04T11:00");
    expected.put("location", null);
    expected.put("version", 0);
    assertThat(reply.<List<Map<String, Object>>>read("$")).containsExactly(expected);
  }

  /** Acceptance 2. */
  @Test
  void anotherZoneSeesItAtItsOwnTimeAndKeepsTheEventsReading() {
    var sam = sam();
    save(sam, event());

    var reply = week(sam, TORONTO);

    assertThat(reply.<String>read("$[0].startAt")).isEqualTo("2027-01-04T11:00:00-05:00");
    assertThat(reply.<String>read("$[0].endAt")).isEqualTo("2027-01-04T13:00:00-05:00");
    assertThat(reply.<String>read("$[0].startLocal")).isEqualTo("2027-01-04T09:00");
    assertThat(reply.<String>read("$[0].endLocal")).isEqualTo("2027-01-04T11:00");
    assertThat(reply.<String>read("$[0].timezone")).isEqualTo(VANCOUVER);
    assertThat(reply.<Map<String, Object>>read("$[0]")).containsEntry("categoryId", null);
  }

  @Test
  void utcIsWrittenAsAnOffset() {
    var sam = sam();
    save(sam, event());

    assertThat(week(sam, "UTC").<String>read("$[0].startAt"))
        .isEqualTo("2027-01-04T16:00:00+00:00");
  }

  /** Acceptance 3. */
  @Test
  void anEventPastMidnightIsOnBothDays() {
    var sam = sam();
    add(sam, "Night shift", VANCOUVER, "2027-01-04T23:00", "2027-01-05T01:00");

    for (var day : List.of("2027-01-04", "2027-01-05")) {
      assertThat(titles(day(sam, day, VANCOUVER))).containsExactly("Night shift");
    }
    assertThat(titles(day(sam, "2027-01-06", VANCOUVER))).isEmpty();
  }

  /** Acceptance 4. */
  @Test
  void whatOnlyTouchesADayIsNotOnIt() {
    var sam = sam();
    add(sam, "Ends at midnight", VANCOUVER, "2027-01-04T22:00", "2027-01-05T00:00");
    add(sam, "Starts at midnight", VANCOUVER, "2027-01-06T00:00", "2027-01-06T01:00");

    assertThat(titles(day(sam, "2027-01-05", VANCOUVER))).isEmpty();
    assertThat(titles(day(sam, "2027-01-04", VANCOUVER))).containsExactly("Ends at midnight");
    assertThat(titles(day(sam, "2027-01-06", VANCOUVER))).containsExactly("Starts at midnight");
  }

  /**
   * Acceptance 5, asked for at UTC-12. The week is from 12:00 UTC on 4 January to 12:00 UTC on 11
   * January, and the events are read at UTC+14.
   */
  @Test
  void theEdgesOfAWeekAtTheWesternExtreme() {
    var sam = sam();
    add(sam, "over as it starts", FARTHEST_EAST, "2027-01-05T01:00", "2027-01-05T02:00");
    add(sam, "first", FARTHEST_EAST, "2027-01-05T01:01", "2027-01-05T02:01");
    add(sam, "last", FARTHEST_EAST, "2027-01-12T01:59", "2027-01-12T02:59");
    add(sam, "begins as it ends", FARTHEST_EAST, "2027-01-12T02:00", "2027-01-12T03:00");

    assertThat(titles(week(sam, FARTHEST_WEST))).containsExactly("first", "last");
  }

  /**
   * Acceptance 5, asked for at UTC+14. The week is from 10:00 UTC on 3 January to 10:00 UTC on 10
   * January, and the events are read at UTC-12.
   */
  @Test
  void theEdgesOfAWeekAtTheEasternExtreme() {
    var sam = sam();
    add(sam, "over as it starts", FARTHEST_WEST, "2027-01-02T21:00", "2027-01-02T22:00");
    add(sam, "first", FARTHEST_WEST, "2027-01-02T21:01", "2027-01-02T22:01");
    add(sam, "last", FARTHEST_WEST, "2027-01-09T21:59", "2027-01-09T22:59");
    add(sam, "begins as it ends", FARTHEST_WEST, "2027-01-09T22:00", "2027-01-09T23:00");

    assertThat(titles(week(sam, FARTHEST_EAST))).containsExactly("first", "last");
  }

  /** Acceptance 6. */
  @Test
  void anEventEightDaysAfterTheFirstDateByTheClockStillBelongsToTheWeek() {
    var sam = sam();
    add(sam, "Far east", FARTHEST_EAST, "2027-01-12T01:00", "2027-01-12T02:00");

    var reply = week(sam, FARTHEST_WEST);

    assertThat(titles(reply)).containsExactly("Far east");
    assertThat(reply.<String>read("$[0].startAt")).isEqualTo("2027-01-10T23:00:00-12:00");
  }

  /** The database is given dates, which the server's own zone must not move. */
  @ParameterizedTest
  @ValueSource(strings = {FARTHEST_EAST, FARTHEST_WEST})
  void theServersZoneDoesNotMoveTheEdges(String serverZone) {
    var sam = sam();
    add(sam, "first", FARTHEST_WEST, "2027-01-02T21:01", "2027-01-02T22:01");
    add(sam, "last", FARTHEST_WEST, "2027-01-09T21:59", "2027-01-09T22:59");
    add(sam, "far east", FARTHEST_EAST, "2027-01-12T01:00", "2027-01-12T02:00");
    var before = TimeZone.getDefault();
    try {
      TimeZone.setDefault(TimeZone.getTimeZone(serverZone));

      assertThat(titles(week(sam, FARTHEST_EAST))).containsExactly("first", "last");
      assertThat(titles(week(sam, FARTHEST_WEST))).contains("far east");
    } finally {
      TimeZone.setDefault(before);
    }
  }

  /** Acceptance 7. */
  @Test
  void aTenDayEventAppearsOnADayInItsMiddle() {
    var sam = sam();
    add(sam, "Field trip", VANCOUVER, "2027-01-01T09:00", "2027-01-11T09:00");
    add(sam, "Sabbatical", VANCOUVER, "2000-01-01T00:00", "2100-12-31T23:00");

    var reply = day(sam, "2027-01-06", VANCOUVER);

    assertThat(titles(reply)).containsExactly("Sabbatical", "Field trip");
    assertThat(reply.<String>read("$[1].startAt")).isEqualTo("2027-01-01T09:00:00-07:00");
    assertThat(reply.<String>read("$[1].endLocal")).isEqualTo("2027-01-11T09:00");
  }

  /** Acceptance 8. */
  @Test
  void oneAccountNeverSeesAnothersEvents() {
    var sam = sam();
    var ana = ana();
    add(sam, "Sam's", VANCOUVER, "2027-01-04T09:00", "2027-01-04T10:00");

    var reply = week(ana, VANCOUVER);

    assertThat(reply.status()).isEqualTo(200);
    assertThat(titles(reply)).isEmpty();
    add(ana, "Ana's", VANCOUVER, "2027-01-04T09:00", "2027-01-04T10:00");
    assertThat(titles(week(ana, VANCOUVER))).containsExactly("Ana's");
    assertThat(titles(week(sam, VANCOUVER))).containsExactly("Sam's");
  }

  /** Acceptance 9. */
  @Test
  void theyAreOrderedByStartThenEndThenTitle() {
    var sam = sam();
    add(sam, "cherry", VANCOUVER, "2027-01-06T09:00", "2027-01-06T10:00");
    add(sam, "nine", VANCOUVER, "2027-01-05T09:00", "2027-01-05T10:00");
    add(sam, "apple", VANCOUVER, "2027-01-06T09:00", "2027-01-06T10:00");
    add(sam, "short", VANCOUVER, "2027-01-05T09:00", "2027-01-05T09:30");
    add(sam, "Banana", VANCOUVER, "2027-01-06T09:00", "2027-01-06T10:00");
    // Later by its own clock, and an hour earlier in fact.
    add(sam, "toronto", TORONTO, "2027-01-05T10:00", "2027-01-05T11:00");

    assertThat(titles(week(sam, VANCOUVER)))
        .containsExactly("toronto", "short", "nine", "apple", "Banana", "cherry");
  }

  /** Acceptance 10. */
  @ParameterizedTest
  @CsvSource({
    "2027-03-04, 200", // 62 days
    "2027-03-05, 422", // 63
    "2027-01-01, 422", // none
    "2026-12-31, 422" // -1
  })
  void aRangeHolds1To62Days(String to, int status) {
    var reply = occurrences(sam(), "2027-01-01", to, VANCOUVER);

    assertThat(reply.status()).isEqualTo(status);
    if (status == 422) {
      assertThat(fieldErrors(reply)).containsExactly("to OUT_OF_RANGE");
    }
  }

  /** Acceptance 11. */
  @ParameterizedTest
  @CsvSource({
    "+02:00, INVALID_FORMAT",
    "Mars/Base, INVALID_FORMAT",
    "america/vancouver, INVALID_FORMAT",
    "'', REQUIRED"
  })
  void anUnknownZoneIsRefused(String zone, String code) {
    var reply = occurrences(sam(), "2027-01-04", "2027-01-11", zone);

    assertThat(fieldErrors(reply)).containsExactly("zone " + code);
  }

  @Test
  void aBadRangeAndABadZoneAreReportedTogether() {
    var reply = occurrences(sam(), "2027-01-04", "2027-01-04", "+02:00");

    assertThat(fieldErrors(reply))
        .containsExactlyInAnyOrder("to OUT_OF_RANGE", "zone INVALID_FORMAT");
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "from=banana&to=2027-01-11&zone=UTC",
        "from=2027-01-04&to=2027-02-30&zone=UTC",
        "from=20270104&to=2027-01-11&zone=UTC",
        "from=&to=2027-01-11&zone=UTC",
        "from=%2B999999999-12-30&to=%2B999999999-12-31&zone=UTC",
        "from=-2027-01-04&to=2027-01-11&zone=UTC",
        "to=2027-01-11&zone=UTC",
        "from=2027-01-04&zone=UTC",
        "from=2027-01-04&to=2027-01-11"
      })
  void aDateThatIsNotADateOrAMissingParameterIsMalformed(String query) {
    assertProblem(sam().get(OCCURRENCES + "?" + query), 400, "MALFORMED_REQUEST");
  }

  @ParameterizedTest
  @CsvSource({"0000-01-01, 0000-01-02", "9999-12-30, 9999-12-31"})
  void theFirstAndLastDatesThatCanBeWrittenAreEmpty(String from, String to) {
    var sam = sam();
    save(sam, event());

    var reply = occurrences(sam, from, to, FARTHEST_EAST);

    assertThat(reply.status()).isEqualTo(200);
    assertThat(titles(reply)).isEmpty();
  }

  /** Acceptance 12. */
  @Test
  void fiveThousandAreAnsweredAndOneMoreIsRefused() {
    var sam = sam();
    insert(5000, "2027-01-05T09:00");
    // Near enough to be read, and not in the week: they do not count.
    insert(100, "2027-01-02T09:00");
    insert(100, "2027-01-12T09:00");

    var all = week(sam, VANCOUVER);

    assertThat(all.status()).isEqualTo(200);
    assertThat(all.<List<String>>read("$[*].itemId")).hasSize(5000).doesNotHaveDuplicates();

    insert(1, "2027-01-06T09:00");
    var refused = week(sam, VANCOUVER);

    assertProblem(refused, 422, "TOO_MANY_RESULTS");
    assertThat(refused.<List<Object>>read("$.fieldErrors")).isEmpty();
    assertThat(refused.<String>read("$.title")).isEqualTo("Too many events in these dates");
  }

  /**
   * Reading in steps, and keeping nothing that has been read. Without the first, every row arrives
   * at once, however early the reading stops. Without the second, memory grows with them.
   */
  @Test
  void theDatabaseHandsRowsOverInStepsAndNoneAreKept() {
    sam();
    insert(1200, "2027-01-05T09:00");
    var owner = new OwnerId(samsId());
    // Only a query that is read in steps stays open in PostgreSQL.
    var open =
        jdbc.sql(
            "select count(*) from pg_cursors"
                + " where statement like 'select * from calendar_items%'");

    new TransactionTemplate(transactions)
        .executeWithoutResult(status -> {
          var session = entities.unwrap(Session.class);
          var from = LocalDate.parse("2027-01-04");
          try (var near = items.findNear(owner, from, from.plusWeeks(1))) {
            var rows = near.iterator();
            rows.next();
            assertThat(open.query(Long.class).single()).isEqualTo(1);

            var read = 1;
            while (rows.hasNext()) {
              rows.next();
              read++;
            }
            assertThat(read).isEqualTo(1200);
            assertThat(session.getStatistics().getEntityCount()).isZero();
          }
        });
  }

  /**
   * Acceptance 13. On 14 March 2027 the day lasts 23 hours, and on 7 November 25. A day taken to be
   * 24 hours long would take in the event after the first and lose the last one of the second.
   */
  @ParameterizedTest
  @CsvSource({
    "2027-03-13, 2027-03-14, 2027-03-15, -05:00, -04:00",
    "2027-11-06, 2027-11-07, 2027-11-08, -04:00, -05:00"
  })
  void theEdgesOfADayWhenTheClocksChange(
      String before, String day, String after, String startOffset, String endOffset) {
    var sam = sam();
    add(sam, "day before", TORONTO, before + "T23:00", day + "T00:00");
    add(sam, "first", TORONTO, day + "T00:00", day + "T00:01");
    add(sam, "last", TORONTO, day + "T23:59", after + "T00:00");
    add(sam, "day after", TORONTO, after + "T00:00", after + "T00:01");

    var reply = day(sam, day, TORONTO);

    assertThat(titles(reply)).containsExactly("first", "last");
    assertThat(reply.<String>read("$[0].startAt")).isEqualTo(day + "T00:00:00" + startOffset);
    assertThat(reply.<String>read("$[1].endAt")).isEqualTo(after + "T00:00:00" + endOffset);
  }

  /** Acceptance 14. */
  @Test
  void nobodyLoggedInIsRefused() {
    assertProblem(
        http.get(OCCURRENCES + "?from=2027-01-04&to=2027-01-11&zone=UTC"), 401, "UNAUTHENTICATED");
  }

  private static void add(Browser browser, String title, String zone, String start, String end) {
    var event = between(zone, start, end);
    event.put("title", title);
    assertThat(save(browser, event).status()).isEqualTo(201);
  }

  private static Http.Reply occurrences(Browser browser, String from, String to, String zone) {
    // Encoded, because a plain "+" in an address means a space.
    return browser.get(
        OCCURRENCES
            + "?from="
            + URLEncoder.encode(from, StandardCharsets.UTF_8)
            + "&to="
            + URLEncoder.encode(to, StandardCharsets.UTF_8)
            + "&zone="
            + URLEncoder.encode(zone, StandardCharsets.UTF_8));
  }

  /** Monday 4 January 2027 to Sunday the 10th. */
  private static Http.Reply week(Browser browser, String zone) {
    return occurrences(browser, "2027-01-04", "2027-01-11", zone);
  }

  private static Http.Reply day(Browser browser, String date, String zone) {
    return occurrences(browser, date, LocalDate.parse(date).plusDays(1).toString(), zone);
  }

  private static List<String> titles(Http.Reply reply) {
    assertThat(reply.status()).isEqualTo(200);
    return reply.read("$[*].title");
  }

  private UUID samsId() {
    return jdbc.sql("select id from users where email = ?").param(EMAIL).query(UUID.class).single();
  }

  /**
   * Half-hour events of Sam's in Vancouver, straight into the table, which the API is too slow for.
   */
  private void insert(int howMany, String startLocal) {
    jdbc.sql(
            "insert into calendar_items (id, owner_id, type, title, start_local, timezone,"
                + " start_offset_seconds, duration_minutes, counts_toward_workload,"
                + " blocks_availability, all_day, version, created_at)"
                + " select gen_random_uuid(), ?, 'EVENT', 'Many', ?::timestamp,"
                + " 'America/Vancouver', -25200, 30, false, true, false, 0, now()"
                + " from generate_series(1, ?)")
        .params(samsId(), startLocal, howMany)
        .update();
  }
}
