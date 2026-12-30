package com.getshitdone.calendar.domain.recurrence;

import static com.getshitdone.calendar.domain.recurrence.Frequency.DAILY;
import static com.getshitdone.calendar.domain.recurrence.Frequency.MONTHLY;
import static com.getshitdone.calendar.domain.recurrence.Frequency.WEEKLY;
import static java.time.DayOfWeek.MONDAY;
import static java.time.DayOfWeek.SUNDAY;
import static java.time.DayOfWeek.WEDNESDAY;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.getshitdone.shared.Failure;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.List;
import java.util.Random;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.MethodSource;

/** The acceptance cases of docs/tickets/CAL-08A.md. */
class RecurrenceRuleTest {

  /** A Monday. */
  private static final LocalDate JANUARY_4 = day("2027-01-04");

  /** Acceptance 1. */
  @Test
  void fourMondaysAreInJanuaryAndNoneInFebruary() {
    var rule = mondaysFourTimes();

    assertThat(rule.datesIn(day("2027-01-01"), day("2027-02-01")))
        .containsExactly(days("2027-01-04", "2027-01-11", "2027-01-18", "2027-01-25"));
    assertThat(rule.datesIn(day("2027-02-01"), day("2027-03-01"))).isEmpty();
  }

  /** Acceptance 2. The end of the range is not included. */
  @Test
  void aRangeInTheMiddleGivesTheDatesInIt() {
    var rule = mondaysFourTimes();

    assertThat(rule.datesIn(day("2027-01-11"), day("2027-01-19")))
        .containsExactly(days("2027-01-11", "2027-01-18"));
    assertThat(rule.datesIn(day("2027-01-11"), day("2027-01-18")))
        .containsExactly(days("2027-01-11"));
  }

  /** Acceptance 3. Weeks are counted from Monday, not from the first date. */
  @Test
  void everyOtherWeekCountsWeeksFromMonday() {
    var rule =
        new RecurrenceRule(
            day("2027-01-06"), WEEKLY, 2, Set.of(MONDAY, WEDNESDAY), null, null, null);

    assertThat(rule.datesIn(day("2027-01-01"), day("2027-02-01")))
        .containsExactly(days("2027-01-06", "2027-01-18", "2027-01-20"));
  }

  /** Acceptance 4. */
  @Test
  void monthsWithoutTheDayAreSkippedAndDoNotUseUpTheCount() {
    var rule = monthly("2027-01-31", 1, 31, null, 4);

    assertThat(rule.datesIn(day("2027-01-01"), day("2028-01-01")))
        .containsExactly(days("2027-01-31", "2027-03-31", "2027-05-31", "2027-07-31"));
    // Asked from later on, the count is still used by the ones before.
    assertThat(rule.datesIn(day("2027-04-01"), day("2028-01-01")))
        .containsExactly(days("2027-05-31", "2027-07-31"));
  }

  /** Acceptance 5. */
  @Test
  void the29thOfFebruaryIsThereInALeapYearOnly() {
    var rule = monthly("2027-01-29", 1, 29, null, null);

    assertThat(rule.datesIn(day("2027-02-01"), day("2027-03-01"))).isEmpty();
    assertThat(rule.datesIn(day("2028-02-01"), day("2028-03-01")))
        .containsExactly(days("2028-02-29"));
  }

  /** Acceptance 6, for each frequency. */
  @ParameterizedTest
  @CsvSource({"DAILY, 2027-01-11", "WEEKLY, 2027-01-11", "MONTHLY, 2027-03-04"})
  void theLastDateIsIncluded(Frequency every, String date) {
    var weekdays = every == WEEKLY ? Set.of(MONDAY) : Set.<DayOfWeek>of();
    var monthDay = every == MONTHLY ? 4 : null;
    var last = day(date);

    var onIt = new RecurrenceRule(JANUARY_4, every, 1, weekdays, monthDay, last, null);
    var before =
        new RecurrenceRule(JANUARY_4, every, 1, weekdays, monthDay, last.minusDays(1), null);

    assertThat(onIt.datesIn(JANUARY_4, day("2028-01-01"))).last().isEqualTo(last);
    assertThat(before.datesIn(JANUARY_4, day("2028-01-01")))
        .isNotEmpty()
        .doesNotContain(last)
        .allSatisfy(used -> assertThat(used).isBefore(last));
  }

  /** Acceptance 7. */
  @Test
  void everyThreeDaysRunsOverTheNewYear() {
    var rule = daily("2027-12-30", 3, null, null);

    assertThat(rule.datesIn(day("2027-12-30"), day("2028-01-07")))
        .containsExactly(days("2027-12-30", "2028-01-02", "2028-01-05"));
  }

  static Stream<Arguments> brokenRules() {
    var monday = Set.of(MONDAY);
    var none = Set.<DayOfWeek>of();
    var day = JANUARY_4;
    return Stream.of(
        broken("first REQUIRED", null, DAILY, 1, none, null, null, null),
        broken("every REQUIRED", day, null, 1, none, null, null, null),
        broken("interval OUT_OF_RANGE", day, DAILY, 0, none, null, null, null),
        broken("interval OUT_OF_RANGE", day, DAILY, -1, none, null, null, null),
        broken("interval OUT_OF_RANGE", day, DAILY, 1000, none, null, null, null),
        broken("weekdays REQUIRED", day, WEEKLY, 1, none, null, null, null),
        broken("weekdays REQUIRED", day, WEEKLY, 1, null, null, null, null),
        broken("weekdays NOT_ALLOWED", day, DAILY, 1, monday, null, null, null),
        broken("weekdays NOT_ALLOWED", day, MONTHLY, 1, monday, 4, null, null),
        broken("monthDay REQUIRED", day, MONTHLY, 1, none, null, null, null),
        broken("monthDay NOT_ALLOWED", day, DAILY, 1, none, 4, null, null),
        broken("monthDay NOT_ALLOWED", day, WEEKLY, 1, monday, 4, null, null),
        broken("monthDay OUT_OF_RANGE", day, MONTHLY, 1, none, 0, null, null),
        broken("monthDay OUT_OF_RANGE", day, MONTHLY, 1, none, 32, null, null),
        broken("until OUT_OF_RANGE", day, DAILY, 1, none, null, day.minusDays(1), null),
        broken("count OUT_OF_RANGE", day, DAILY, 1, none, null, null, 0),
        broken("count OUT_OF_RANGE", day, DAILY, 1, none, null, null, 10_000),
        broken("until NOT_ALLOWED, count NOT_ALLOWED", day, DAILY, 1, none, null, day, 1),
        broken("first OUT_OF_RANGE", day, WEEKLY, 1, Set.of(WEDNESDAY), null, null, null),
        broken("first OUT_OF_RANGE", day, MONTHLY, 1, none, 5, null, null),
        // Several at once.
        broken(
            "interval OUT_OF_RANGE, weekdays REQUIRED, monthDay NOT_ALLOWED,"
                + " until OUT_OF_RANGE, count OUT_OF_RANGE",
            day,
            WEEKLY,
            0,
            none,
            3,
            day.minusDays(1),
            0),
        broken(
            "first REQUIRED, every REQUIRED, interval OUT_OF_RANGE, until NOT_ALLOWED,"
                + " count NOT_ALLOWED",
            null,
            null,
            0,
            monday,
            99,
            day,
            5),
        broken(
            "first OUT_OF_RANGE, interval OUT_OF_RANGE, monthDay NOT_ALLOWED",
            day,
            WEEKLY,
            1000,
            Set.of(SUNDAY),
            1,
            null,
            null));
  }

  /** Acceptance 8. */
  @ParameterizedTest(name = "{0}")
  @MethodSource("brokenRules")
  void everyWrongFieldOfARuleIsNamed(
      String expected,
      LocalDate first,
      Frequency every,
      int interval,
      Set<DayOfWeek> weekdays,
      Integer monthDay,
      LocalDate until,
      Integer count) {
    assertThatThrownBy(
            () -> new RecurrenceRule(first, every, interval, weekdays, monthDay, until, count))
        .isInstanceOfSatisfying(
            Failure.class,
            failure -> {
              assertThat(failure.code()).isEqualTo("INVALID_FIELDS");
              assertThat(failure.fieldErrors())
                  .extracting(error -> error.field() + " " + error.code())
                  .containsExactlyInAnyOrder(expected.split(", "));
            });
  }

  @Test
  void theEdgesOfEachFieldAreAllowed() {
    assertThat(daily("2027-01-04", 999, null, 9999).datesIn(JANUARY_4, day("2030-01-01")))
        .containsExactly(days("2027-01-04", "2029-09-29"));
    assertThat(daily("2027-01-04", 1, JANUARY_4, null).datesIn(JANUARY_4, day("2030-01-01")))
        .containsExactly(JANUARY_4);
    assertThat(daily("2027-01-04", 1, null, 1).datesIn(JANUARY_4, day("2030-01-01")))
        .containsExactly(JANUARY_4);
    assertThat(monthly("2027-01-01", 1, 1, null, 2).datesIn(JANUARY_4, day("2030-01-01")))
        .containsExactly(days("2027-02-01"));
  }

  @Test
  void theDaysOfAWeeklyRuleAreCopied() {
    var chosen = EnumSet.of(MONDAY);
    var rule = new RecurrenceRule(JANUARY_4, WEEKLY, 1, chosen, null, null, null);

    chosen.add(WEDNESDAY);

    assertThat(rule.weekdays()).containsExactly(MONDAY);
    assertThat(rule.datesIn(JANUARY_4, day("2027-01-11"))).containsExactly(JANUARY_4);
    assertThatThrownBy(() -> rule.weekdays().add(SUNDAY))
        .isInstanceOf(UnsupportedOperationException.class);
  }

  @ParameterizedTest
  @CsvSource({
    "2026-12-01, 2027-01-04", // before the first date
    "2027-01-26, 2027-03-01", // after the last one
    "2027-01-11, 2027-01-11", // of no days
    "2027-01-12, 2027-01-18" // between two dates
  })
  void aRangeWithNoDateGivesAnEmptyList(String from, String to) {
    assertThat(mondaysFourTimes().datesIn(day(from), day(to))).isEmpty();
  }

  @Test
  void aRangeThatEndsBeforeItStartsIsAMistake() {
    assertThatThrownBy(() -> mondaysFourTimes().datesIn(day("2027-01-11"), day("2027-01-10")))
        .isInstanceOf(IllegalArgumentException.class);
  }

  /** No date outside the range is made, so the end of Java's calendar is no special case. */
  @ParameterizedTest
  @CsvSource({"DAILY", "WEEKLY", "MONTHLY"})
  void theLastDaysThatJavaHasAreAnswered(Frequency every) {
    var weekdays = every == WEEKLY ? EnumSet.allOf(DayOfWeek.class) : Set.<DayOfWeek>of();
    var monthDay = every == MONTHLY ? 4 : null;
    var rule = new RecurrenceRule(JANUARY_4, every, 1, weekdays, monthDay, null, null);
    var from = LocalDate.MAX.minusDays(40);

    assertThat(rule.datesIn(from, LocalDate.MAX))
        .isNotEmpty()
        .allSatisfy(used -> assertThat(used).isBetween(from, LocalDate.MAX.minusDays(1)));
  }

  /**
   * Acceptance 9. The same dates as a slow version that walks day by day and shares no arithmetic
   * with the real one.
   */
  @Test
  void agreesWithWalkingDayByDay() {
    var random = new Random(20270104);
    var answered = new EnumMap<Frequency, Integer>(Frequency.class);
    var far = 0;

    for (var i = 0; i < 12_000; i++) {
      var rule = randomRule(random, Frequency.values()[i % 3]);
      var distant = random.nextInt(10) == 0;
      var from =
          rule.first().plusDays(distant ? random.nextInt(40_000) : random.nextInt(1200) - 400);
      var to = from.plusDays(random.nextInt(10) == 0 ? 0 : random.nextInt(500));

      var dates = rule.datesIn(from, to);

      assertThat(dates).as("%s from %s to %s", rule, from, to).isEqualTo(walked(rule, from, to));
      if (!dates.isEmpty()) {
        answered.merge(rule.every(), 1, Integer::sum);
        far += distant ? 1 : 0;
      }
    }

    // Agreeing on nothing would prove nothing.
    assertThat(answered.values()).hasSize(3).allSatisfy(n -> assertThat(n).isGreaterThan(1000));
    assertThat(far).isGreaterThan(200);
  }

  /**
   * Acceptance 10. What is counted is each day, or month, that the calculation considers. Walking
   * from the first date would consider 36,000 days.
   */
  @Test
  void aDistantRangeIsReachedWithoutWalkingThere() {
    var rule = daily("2000-01-01", 1, null, null);
    var looked = new AtomicInteger();

    var dates = rule.datesIn(day("2099-06-01"), day("2099-06-08"), looked::incrementAndGet);

    assertThat(dates).hasSize(7).startsWith(day("2099-06-01")).endsWith(day("2099-06-07"));
    assertThat(looked).hasValue(7);
  }

  /** The count follows from arithmetic too, except in a monthly rule. */
  @Test
  void otherRulesReachADistantRangeTheSameWay() {
    var lastWeek = new AtomicInteger();
    var counted = daily("2000-01-01", 1, null, 9999);
    assertThat(counted.datesIn(day("2027-05-17"), day("2030-01-01"), lastWeek::incrementAndGet))
        .containsExactly(day("2027-05-17"));
    assertThat(lastWeek).hasValue(1);

    var weeks = new AtomicInteger();
    var weekly =
        new RecurrenceRule(
            day("2000-01-03"), WEEKLY, 1, Set.of(MONDAY, WEDNESDAY), null, null, 9999);
    assertThat(weekly.datesIn(day("2090-06-05"), day("2090-06-12"), weeks::incrementAndGet))
        .hasSize(2);
    assertThat(weeks.get()).isLessThanOrEqualTo(4);

    var months = new AtomicInteger();
    var monthly = monthly("2000-01-15", 1, 15, null, null);
    assertThat(monthly.datesIn(day("2099-06-01"), day("2099-07-01"), months::incrementAndGet))
        .hasSize(1);
    assertThat(months).hasValue(1);
  }

  private static RecurrenceRule randomRule(Random random, Frequency every) {
    var interval = random.nextInt(10) == 0 ? 1 + random.nextInt(999) : 1 + random.nextInt(5);
    Set<DayOfWeek> weekdays = Set.of();
    if (every == WEEKLY) {
      var chosen = EnumSet.noneOf(DayOfWeek.class);
      var bits = 1 + random.nextInt(127);
      for (var weekday : DayOfWeek.values()) {
        if ((bits & 1 << weekday.ordinal()) != 0) {
          chosen.add(weekday);
        }
      }
      weekdays = chosen;
    }
    Integer monthDay = null;
    if (every == MONTHLY) {
      // Often one of the days that some months lack.
      monthDay = random.nextBoolean() ? 28 + random.nextInt(4) : 1 + random.nextInt(31);
    }
    var first = day("2000-01-01").plusDays(random.nextInt(11_000));
    while (every == WEEKLY && !weekdays.contains(first.getDayOfWeek())
        || every == MONTHLY && first.getDayOfMonth() != monthDay) {
      first = first.plusDays(1);
    }
    var ending = random.nextInt(3);
    var until = ending == 1 ? first.plusDays(random.nextInt(800)) : null;
    Integer count = null;
    if (ending == 2) {
      count = 1 + random.nextInt(random.nextInt(10) == 0 ? 9999 : 30);
    }
    return new RecurrenceRule(first, every, interval, weekdays, monthDay, until, count);
  }

  /** Every day from the first one, asking of each whether the rule uses it. */
  private static List<LocalDate> walked(RecurrenceRule rule, LocalDate from, LocalDate to) {
    var dates = new ArrayList<LocalDate>();
    var used = 0;
    for (var day = rule.first(); day.isBefore(to); day = day.plusDays(1)) {
      if (rule.until() != null && day.isAfter(rule.until())) {
        break;
      }
      if (!uses(rule, day)) {
        continue;
      }
      if (rule.count() != null && used == rule.count()) {
        break;
      }
      used++;
      if (!day.isBefore(from)) {
        dates.add(day);
      }
    }
    return dates;
  }

  private static boolean uses(RecurrenceRule rule, LocalDate day) {
    return switch (rule.every()) {
      case DAILY -> ChronoUnit.DAYS.between(rule.first(), day) % rule.interval() == 0;
      case WEEKLY -> {
        var monday = TemporalAdjusters.previousOrSame(MONDAY);
        var weeks = ChronoUnit.WEEKS.between(rule.first().with(monday), day.with(monday));
        yield rule.weekdays().contains(day.getDayOfWeek()) && weeks % rule.interval() == 0;
      }
      case MONTHLY -> {
        var months = ChronoUnit.MONTHS.between(YearMonth.from(rule.first()), YearMonth.from(day));
        yield day.getDayOfMonth() == rule.monthDay() && months % rule.interval() == 0;
      }
    };
  }

  private static RecurrenceRule mondaysFourTimes() {
    return new RecurrenceRule(JANUARY_4, WEEKLY, 1, Set.of(MONDAY), null, null, 4);
  }

  private static RecurrenceRule daily(String first, int interval, LocalDate until, Integer count) {
    return new RecurrenceRule(day(first), DAILY, interval, Set.of(), null, until, count);
  }

  private static RecurrenceRule monthly(
      String first, int interval, int monthDay, LocalDate until, Integer count) {
    return new RecurrenceRule(day(first), MONTHLY, interval, Set.of(), monthDay, until, count);
  }

  private static Arguments broken(Object... rule) {
    return Arguments.of(rule);
  }

  private static LocalDate day(String date) {
    return LocalDate.parse(date);
  }

  private static LocalDate[] days(String... dates) {
    return Stream.of(dates).map(LocalDate::parse).toArray(LocalDate[]::new);
  }
}
