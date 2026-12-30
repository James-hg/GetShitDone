package com.getshitdone.calendar.domain.recurrence;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

/**
 * On which dates something repeats. It knows nothing of items, zones or clocks. A rule that exists
 * is valid.
 *
 * @param first the first date, which fits the rule itself
 * @param interval every how many days, weeks or months
 * @param weekdays the days of a weekly rule, and empty for the others
 * @param monthDay the day of a monthly rule, and null for the others. A month without it is skipped
 * @param until the last date that may be used, or null
 * @param count how many dates there are, or null. Without this and {@code until} it never ends
 */
public record RecurrenceRule(
    LocalDate first,
    Frequency every,
    int interval,
    Set<DayOfWeek> weekdays,
    Integer monthDay,
    LocalDate until,
    Integer count) {

  private static final int LONGEST_INTERVAL = 999;
  private static final int LONGEST_COUNT = 9999;
  private static final int LONGEST_MONTH = 31;

  /**
   * @throws Failure {@code INVALID_FIELDS}, naming every field that is wrong
   */
  public RecurrenceRule {
    // A copy, so that the caller cannot change the rule afterwards.
    weekdays = weekdays == null ? Set.of() : Set.copyOf(weekdays);

    var errors = new ArrayList<FieldError>();
    if (first == null) {
      errors.add(new FieldError("first", FieldError.Code.REQUIRED, "Enter a date"));
    }
    if (every == null) {
      errors.add(new FieldError("every", FieldError.Code.REQUIRED, "Choose how often"));
    }
    if (interval < 1 || interval > LONGEST_INTERVAL) {
      errors.add(new FieldError("interval", FieldError.Code.OUT_OF_RANGE, "Enter 1 to 999"));
    }

    // Without a frequency, it is not known which of these a rule should have.
    if (every == Frequency.WEEKLY) {
      if (weekdays.isEmpty()) {
        errors.add(new FieldError("weekdays", FieldError.Code.REQUIRED, "Choose a day"));
      } else if (first != null && !weekdays.contains(first.getDayOfWeek())) {
        errors.add(
            new FieldError(
                "first", FieldError.Code.OUT_OF_RANGE, "Start on one of the chosen days"));
      }
    } else if (every != null && !weekdays.isEmpty()) {
      errors.add(
          new FieldError("weekdays", FieldError.Code.NOT_ALLOWED, "Only a weekly rule has days"));
    }
    if (every == Frequency.MONTHLY) {
      if (monthDay == null) {
        errors.add(new FieldError("monthDay", FieldError.Code.REQUIRED, "Choose a day"));
      } else if (monthDay < 1 || monthDay > LONGEST_MONTH) {
        errors.add(new FieldError("monthDay", FieldError.Code.OUT_OF_RANGE, "Enter 1 to 31"));
      } else if (first != null && first.getDayOfMonth() != monthDay) {
        errors.add(
            new FieldError(
                "first", FieldError.Code.OUT_OF_RANGE, "Start on the chosen day of the month"));
      }
    } else if (every != null && monthDay != null) {
      errors.add(
          new FieldError("monthDay", FieldError.Code.NOT_ALLOWED, "Only a monthly rule has a day"));
    }

    // One error for a field: what is wrong with it alone comes first.
    var endsTwice = until != null && count != null;
    if (until != null && first != null && until.isBefore(first)) {
      errors.add(
          new FieldError("until", FieldError.Code.OUT_OF_RANGE, "Do not end before the start"));
    } else if (endsTwice) {
      errors.add(new FieldError("until", FieldError.Code.NOT_ALLOWED, "End on a date or a count"));
    }
    if (count != null && (count < 1 || count > LONGEST_COUNT)) {
      errors.add(new FieldError("count", FieldError.Code.OUT_OF_RANGE, "Enter 1 to 9999"));
    } else if (endsTwice) {
      errors.add(new FieldError("count", FieldError.Code.NOT_ALLOWED, "End on a date or a count"));
    }

    if (!errors.isEmpty()) {
      throw Failure.invalidFields(errors);
    }
  }

  /**
   * The dates of the rule from {@code from} up to, and not including, {@code to}, in order.
   *
   * @throws IllegalArgumentException if {@code to} is before {@code from}
   */
  public List<LocalDate> datesIn(LocalDate from, LocalDate to) {
    return datesIn(from, to, () -> {});
  }

  /**
   * As {@link #datesIn(LocalDate, LocalDate)}. {@code looked} runs once for each day, or month for
   * a monthly rule, that is considered, so that a test can see that a distant range is reached
   * without walking there.
   *
   * <p>Days are counted as numbers, so that no date outside the range is ever made.
   */
  List<LocalDate> datesIn(LocalDate from, LocalDate to, Runnable looked) {
    if (to.isBefore(from)) {
      throw new IllegalArgumentException("A range does not end before it starts");
    }
    var lower = Math.max(from.toEpochDay(), first.toEpochDay());
    var upper = to.toEpochDay();
    if (until != null) {
      upper = Math.min(upper, until.toEpochDay() + 1);
    }
    if (lower >= upper) {
      return List.of();
    }
    return switch (every) {
      case DAILY -> daily(lower, upper, looked);
      case WEEKLY -> weekly(lower, upper, looked);
      case MONTHLY -> monthly(lower, upper, looked);
    };
  }

  /** Whether the dates before this one, numbered from nought, have used up the count. */
  private boolean isSpent(long number) {
    return count != null && number >= count;
  }

  private List<LocalDate> daily(long lower, long upper, Runnable looked) {
    var start = first.toEpochDay();
    var dates = new ArrayList<LocalDate>();
    // Straight to the first one that is not before the range.
    for (var number = Math.ceilDiv(lower - start, interval); ; number++) {
      var day = start + number * interval;
      if (day >= upper || isSpent(number)) {
        return List.copyOf(dates);
      }
      looked.run();
      dates.add(LocalDate.ofEpochDay(day));
    }
  }

  private List<LocalDate> weekly(long lower, long upper, Runnable looked) {
    var start = first.toEpochDay();
    var monday = start - (first.getDayOfWeek().getValue() - 1);
    var period = 7L * interval;
    // The chosen days, as days after Monday.
    var days = weekdays.stream().mapToInt(day -> day.getValue() - 1).sorted().toArray();
    // Chosen days of the first week that are before the first date are not part of the rule.
    var before = weekdays.stream().filter(day -> day.compareTo(first.getDayOfWeek()) < 0).count();
    var dates = new ArrayList<LocalDate>();
    // Straight to the last week of the rule that starts no later than the range.
    for (var week = (lower - monday) / period; ; week++) {
      for (var i = 0; i < days.length; i++) {
        var day = monday + week * period + days[i];
        if (day >= upper || isSpent(week * days.length + i - before)) {
          return List.copyOf(dates);
        }
        looked.run();
        if (day >= lower) {
          dates.add(LocalDate.ofEpochDay(day));
        }
      }
    }
  }

  private List<LocalDate> monthly(long lower, long upper, Runnable looked) {
    var startMonth = monthNumber(first);
    var lastMonth = monthNumber(LocalDate.ofEpochDay(upper - 1));
    // With a count, how many have gone before must be known, and months without the day do not
    // count, so the months are walked. There are few of them. Without one, straight to the range.
    var skipped =
        count == null ? (monthNumber(LocalDate.ofEpochDay(lower)) - startMonth) / interval : 0;
    var used = 0;
    var dates = new ArrayList<LocalDate>();
    for (var month = startMonth + skipped * interval;
        month <= lastMonth && !isSpent(used);
        month += interval) {
      looked.run();
      var yearMonth =
          YearMonth.of((int) Math.floorDiv(month, 12), (int) Math.floorMod(month, 12) + 1);
      if (!yearMonth.isValidDay(monthDay)) {
        continue;
      }
      used++;
      var day = yearMonth.atDay(monthDay).toEpochDay();
      if (day >= lower && day < upper) {
        dates.add(LocalDate.ofEpochDay(day));
      }
    }
    return List.copyOf(dates);
  }

  /** Months in order, as numbers. */
  private static long monthNumber(LocalDate date) {
    return date.getYear() * 12L + date.getMonthValue() - 1;
  }
}
