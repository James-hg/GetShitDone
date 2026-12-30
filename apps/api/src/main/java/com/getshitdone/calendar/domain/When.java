package com.getshitdone.calendar.domain;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;
import com.getshitdone.shared.FieldErrors;
import com.getshitdone.shared.RegionZone;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;

/**
 * The fields that say when, as they were typed and not yet checked. They go together. Any but
 * {@code allDay} may be null.
 *
 * @param endDate the day after the last one
 */
public record When(
    boolean allDay,
    LocalDate startDate,
    LocalDate endDate,
    String timezone,
    LocalDateTime startLocal,
    LocalDateTime endLocal) {

  private static final int FIRST_YEAR = 2000;
  private static final int LAST_YEAR = 2100;
  private static final LocalDate FIRST_DAY = LocalDate.of(FIRST_YEAR, 1, 1);
  private static final LocalDate LAST_DAY = LocalDate.of(LAST_YEAR, 12, 31);

  /** The fields that would say what this timing says. */
  static When of(Timing timing) {
    return switch (timing) {
      case Timing.Timed timed ->
          new When(
              false,
              null,
              null,
              timed.start().zone().getId(),
              timed.start().local(),
              timed.endLocal());
      case Timing.Point(var at) -> new When(false, null, null, at.zone().getId(), at.local(), null);
      case Timing.AllDay(var start, var end) -> new When(true, start, end, null, null, null);
    };
  }

  /**
   * What these say for an item of one kind. Every field that is wrong is reported, including each
   * one that the kind does not have. Returns null if there is no timing to make.
   */
  Timing read(ItemType kind, FieldErrors errors) {
    // A kind without an all-day form has the same fields whatever it is told.
    if (allDay && !kind.mayBeAllDay()) {
      notAllowed(errors, "allDay", true);
    }
    if (allDay && kind.mayBeAllDay()) {
      notAllowed(errors, "timezone", timezone);
      notAllowed(errors, "startLocal", startLocal);
      notAllowed(errors, "endLocal", endLocal);
      return days(kind, errors);
    }
    notAllowed(errors, "startDate", startDate);
    notAllowed(errors, "endDate", endDate);
    return switch (kind) {
      case EVENT, WORK_BLOCK, FREE_BLOCK -> timed(errors);
      case REMINDER -> {
        notAllowed(errors, "endLocal", endLocal);
        yield point(errors);
      }
    };
  }

  private static void notAllowed(FieldErrors errors, String field, Object sent) {
    if (sent != null) {
      errors.check(() -> {
        throw Failure.invalidField(
            field, FieldError.Code.NOT_ALLOWED, "This kind of item does not take this");
      });
    }
  }

  private Timing days(ItemType kind, FieldErrors errors) {
    var start = errors.check(() -> date("startDate", startDate, LAST_DAY));
    // The day after the last one, so it may be one day further.
    var end = errors.check(() -> date("endDate", endDate, LAST_DAY.plusDays(1)));
    if (start == null || end == null) {
      return null;
    }
    return errors.check(() -> {
      if (!end.isAfter(start)) {
        throw Failure.invalidField(
            "endDate", FieldError.Code.NOT_AFTER_START, "End after the start");
      }
      if (kind == ItemType.REMINDER && !end.equals(start.plusDays(1))) {
        throw Failure.invalidField(
            "endDate", FieldError.Code.OUT_OF_RANGE, "A reminder is for one day");
      }
      return new Timing.AllDay(start, end);
    });
  }

  private static LocalDate date(String field, LocalDate date, LocalDate last) {
    if (date == null) {
      throw Failure.invalidField(field, FieldError.Code.REQUIRED, "Enter a date");
    }
    if (date.isBefore(FIRST_DAY) || date.isAfter(last)) {
      throw Failure.invalidField(
          field, FieldError.Code.OUT_OF_RANGE, "Use a year from 2000 to 2100");
    }
    return date;
  }

  private Timing timed(FieldErrors errors) {
    var zone = zone(errors);
    var start = errors.check(() -> time("startLocal", startLocal, zone));
    var end = errors.check(() -> time("endLocal", endLocal, zone));
    // Only two times that exist can be compared.
    var range = start == null || end == null ? null : errors.check(() -> range(start, end));
    return range == null
        ? null
        : new Timing.Timed(start, Duration.between(range.start(), range.end()));
  }

  private Timing point(FieldErrors errors) {
    var zone = zone(errors);
    var at = errors.check(() -> time("startLocal", startLocal, zone));
    return at == null ? null : new Timing.Point(at);
  }

  private ZoneId zone(FieldErrors errors) {
    var region = errors.check(() -> RegionZone.of(timezone));
    return region == null ? null : region.zone();
  }

  /**
   * Checks one typed time. Returns null if it is well formed but there is no zone to find it in,
   * which has been reported already.
   */
  private static SourceTime time(String field, LocalDateTime local, ZoneId zone) {
    if (local == null) {
      throw Failure.invalidField(field, FieldError.Code.REQUIRED, "Enter a date and time");
    }
    if (local.getSecond() != 0 || local.getNano() != 0) {
      throw Failure.invalidField(field, FieldError.Code.INVALID_FORMAT, "Use whole minutes");
    }
    if (local.getYear() < FIRST_YEAR || local.getYear() > LAST_YEAR) {
      throw Failure.invalidField(
          field, FieldError.Code.OUT_OF_RANGE, "Use a year from 2000 to 2100");
    }
    if (zone == null) {
      return null;
    }
    try {
      return SourceTime.of(local, zone);
    } catch (Failure failure) {
      var skipped = failure.fieldErrors().getFirst();
      throw Failure.invalidFields(
          List.of(new FieldError(field, skipped.code(), skipped.message(), skipped.suggestion())));
    }
  }

  private static TimedRange range(SourceTime start, SourceTime end) {
    var from = start.instant();
    var to = end.instant();
    if (!to.isAfter(from)) {
      throw Failure.invalidField(
          "endLocal", FieldError.Code.NOT_AFTER_START, "End after the start");
    }
    return new TimedRange(from, to);
  }
}
