package com.getshitdone.calendar.domain;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;
import com.getshitdone.shared.FieldErrors;
import com.getshitdone.shared.RegionZone;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Objects;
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
  private final boolean blocksAvailability;
  private final String description;
  private final String location;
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
      boolean blocksAvailability,
      String description,
      String location,
      long version) {
    this.id = id;
    this.title = title;
    this.type = type;
    this.start = start;
    this.duration = duration;
    this.categoryId = categoryId;
    this.countsTowardWorkload = countsTowardWorkload;
    this.blocksAvailability = blocksAvailability;
    this.description = description;
    this.location = location;
    this.version = version;
  }

  /**
   * A new item, from what a person typed.
   *
   * @param category the owner's category, or null for none
   * @param countsTowardWorkload what the person said, or null to take the category's setting
   * @param blocksAvailability what the person said, or null for yes
   * @param description may be null, as may {@code location}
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
      Boolean countsTowardWorkload,
      Boolean blocksAvailability,
      String description,
      String location) {
    var errors = new FieldErrors();
    var checkedType = errors.check(() -> ItemType.of(type));
    var checkedTitle = errors.check(() -> ItemTitle.of(title));
    var timed = timed(errors, timezone, startLocal, endLocal);
    var checkedDescription = errors.check(() -> ItemDescription.of(description));
    var checkedLocation = errors.check(() -> ItemLocation.of(location));
    errors.throwIfAny();

    var counts =
        countsTowardWorkload != null
            ? countsTowardWorkload
            : category != null && category.countsTowardWorkload();
    return new CalendarItem(
        id,
        checkedTitle,
        checkedType,
        timed.start(),
        timed.duration(),
        category == null ? null : category.id(),
        counts,
        blocksAvailability == null || blocksAvailability,
        checkedDescription,
        checkedLocation,
        0);
  }

  /**
   * This item with a change made to it, by the same rules as a new one. It keeps its version.
   *
   * <p>Times that are sent and equal what is saved are left alone, so that an event which ends in a
   * repeated hour does not change its length when something else is edited.
   *
   * @param category the category that the item will be in, or null for none
   * @throws Failure {@code INVALID_FIELDS}, naming every field that is wrong
   */
  public CalendarItem changed(ItemChange change, Category category) {
    var errors = new FieldErrors();
    var newTitle =
        change.title() == null ? title : errors.check(() -> ItemTitle.of(change.title().value()));
    var newStart = start;
    var newDuration = duration;
    if (movesTime(change)) {
      var timed =
          timed(
              errors,
              value(change.timezone()),
              value(change.startLocal()),
              value(change.endLocal()));
      if (timed != null) {
        newStart = timed.start();
        newDuration = timed.duration();
      }
    }
    var newDescription =
        change.description() == null
            ? description
            : errors.check(() -> ItemDescription.of(change.description().value()));
    var newLocation =
        change.location() == null
            ? location
            : errors.check(() -> ItemLocation.of(change.location().value()));
    errors.throwIfAny();

    var newCategoryId = category == null ? null : category.id();
    // Stated, or taken afresh when it is cleared or the category changes.
    var counts = countsTowardWorkload;
    if (value(change.countsTowardWorkload()) != null) {
      counts = change.countsTowardWorkload().value();
    } else if (change.countsTowardWorkload() != null
        || !Objects.equals(newCategoryId, categoryId)) {
      counts = category != null && category.countsTowardWorkload();
    }
    var blocks =
        change.blocksAvailability() == null
            ? blocksAvailability
            : !Boolean.FALSE.equals(change.blocksAvailability().value());
    return new CalendarItem(
        id,
        newTitle,
        type,
        newStart,
        newDuration,
        newCategoryId,
        counts,
        blocks,
        newDescription,
        newLocation,
        version);
  }

  /** This item as saved after a change. */
  public CalendarItem atVersion(long saved) {
    return new CalendarItem(
        id,
        title,
        type,
        start,
        duration,
        categoryId,
        countsTowardWorkload,
        blocksAvailability,
        description,
        location,
        saved);
  }

  /** Whether everything but the version is the same. */
  public boolean sameAs(CalendarItem other) {
    return id.equals(other.id)
        && title.equals(other.title)
        && type == other.type
        && start.equals(other.start)
        && duration.equals(other.duration)
        && Objects.equals(categoryId, other.categoryId)
        && countsTowardWorkload == other.countsTowardWorkload
        && blocksAvailability == other.blocksAvailability
        && Objects.equals(description, other.description)
        && Objects.equals(location, other.location);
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

  /** The clock reading in its own zone at which it ends. It follows from the duration. */
  public LocalDateTime endLocal() {
    return LocalDateTime.ofInstant(range().end(), start.zone());
  }

  /** Null if it has none. */
  public UUID categoryId() {
    return categoryId;
  }

  public boolean countsTowardWorkload() {
    return countsTowardWorkload;
  }

  public boolean blocksAvailability() {
    return blocksAvailability;
  }

  /** Null if there is none. */
  public String description() {
    return description;
  }

  /** Null if there is none. */
  public String location() {
    return location;
  }

  public long version() {
    return version;
  }

  /** Titles are private, so they stay out of logs. */
  @Override
  public String toString() {
    return "CalendarItem[id=" + id + "]";
  }

  /** The three fields that say when go together. */
  private boolean movesTime(ItemChange change) {
    if (change.timezone() == null && change.startLocal() == null && change.endLocal() == null) {
      return false;
    }
    return !(start.zone().getId().equals(value(change.timezone()))
        && start.local().equals(value(change.startLocal()))
        && endLocal().equals(value(change.endLocal())));
  }

  private static <T> T value(ItemChange.Given<T> given) {
    return given == null ? null : given.value();
  }

  private record Timed(SourceTime start, Duration duration) {}

  /** Returns null if anything about the times is wrong, having reported it. */
  private static Timed timed(
      FieldErrors errors, String timezone, LocalDateTime startLocal, LocalDateTime endLocal) {
    var region = errors.check(() -> RegionZone.of(timezone));
    var zone = region == null ? null : region.zone();
    var start = errors.check(() -> time("startLocal", startLocal, zone));
    var end = errors.check(() -> time("endLocal", endLocal, zone));
    // Only two times that exist can be compared.
    var range = start == null || end == null ? null : errors.check(() -> range(start, end));
    return range == null ? null : new Timed(start, Duration.between(range.start(), range.end()));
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
