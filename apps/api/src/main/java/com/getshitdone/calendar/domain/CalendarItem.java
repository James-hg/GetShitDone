package com.getshitdone.calendar.domain;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;
import com.getshitdone.shared.FieldErrors;
import com.getshitdone.shared.RegionZone;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

/** A saved event: when it starts on the clock, and how long it lasts. */
public final class CalendarItem {

  private static final int FIRST_YEAR = 2000;
  private static final int LAST_YEAR = 2100;

  private final UUID id;
  private final String title;
  private final ItemType type;
  private final SourceTime start;
  private final Duration duration;
  private final UUID categoryId;
  private final boolean countsTowardWorkload;
  private final long version;

  /** For an item that has passed the rules already, such as a stored one. */
  public CalendarItem(
      UUID id,
      String title,
      ItemType type,
      SourceTime start,
      Duration duration,
      UUID categoryId,
      boolean countsTowardWorkload,
      long version) {
    this.id = id;
    this.title = title;
    this.type = type;
    this.start = start;
    this.duration = duration;
    this.categoryId = categoryId;
    this.countsTowardWorkload = countsTowardWorkload;
    this.version = version;
  }

  /**
   * A new item, from what a person typed.
   *
   * @param category the owner's category, or null for none
   * @param countsTowardWorkload what the person said, or null to take the category's setting
   * @throws Failure {@code INVALID_FIELDS}, naming every field that is wrong
   */
  public static CalendarItem create(
      UUID id,
      String type,
      String title,
      String timezone,
      LocalDateTime startLocal,
      LocalDateTime endLocal,
      Category category,
      Boolean countsTowardWorkload) {
    var errors = new FieldErrors();
    var checkedType = errors.check(() -> ItemType.of(type));
    var checkedTitle = errors.check(() -> ItemTitle.of(title));
    var region = errors.check(() -> RegionZone.of(timezone));
    var zone = region == null ? null : region.zone();
    var start = errors.check(() -> time("startLocal", startLocal, zone));
    var end = errors.check(() -> time("endLocal", endLocal, zone));
    // Only two times that exist can be compared.
    var range = start == null || end == null ? null : errors.check(() -> range(start, end));
    errors.throwIfAny();

    var counts =
        countsTowardWorkload != null
            ? countsTowardWorkload
            : category != null && category.countsTowardWorkload();
    return new CalendarItem(
        id,
        checkedTitle,
        checkedType,
        start,
        Duration.between(range.start(), range.end()),
        category == null ? null : category.id(),
        counts,
        0);
  }

  public UUID id() {
    return id;
  }

  public String title() {
    return title;
  }

  public ItemType type() {
    return type;
  }

  public SourceTime start() {
    return start;
  }

  public Duration duration() {
    return duration;
  }

  /** The instants it covers, by the clock rules of now. */
  public TimedRange range() {
    var from = start.instant();
    return new TimedRange(from, from.plus(duration));
  }

  /** Null if it has none. */
  public UUID categoryId() {
    return categoryId;
  }

  public boolean countsTowardWorkload() {
    return countsTowardWorkload;
  }

  public long version() {
    return version;
  }

  /** Titles are private, so they stay out of logs. */
  @Override
  public String toString() {
    return "CalendarItem[id=" + id + "]";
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
