package com.getshitdone.calendar.domain;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;
import com.getshitdone.shared.FieldErrors;
import java.util.Objects;
import java.util.UUID;

/** A saved item of any kind, and when it is. */
public final class CalendarItem {

  private final UUID id;
  private final String title;
  private final ItemType type;
  private final Timing timing;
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
      Timing timing,
      UUID categoryId,
      boolean countsTowardWorkload,
      boolean blocksAvailability,
      String description,
      String location,
      long version) {
    this.id = id;
    this.title = title;
    this.type = type;
    this.timing = timing;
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
   * @param blocksAvailability what the person said, or null for the kind's own answer
   * @param description may be null, as may {@code location}
   * @throws Failure {@code INVALID_FIELDS}, naming every field that is wrong
   */
  public static CalendarItem create(
      UUID id,
      String type,
      String title,
      When when,
      Category category,
      Boolean countsTowardWorkload,
      Boolean blocksAvailability,
      String description,
      String location) {
    var errors = new FieldErrors();
    var checkedType = errors.check(() -> ItemType.of(type));
    var checkedTitle = errors.check(() -> ItemTitle.of(title));
    // Without a known kind, the times are checked as an event's.
    var timing = when.read(checkedType == null ? ItemType.EVENT : checkedType, errors);
    var checkedDescription = errors.check(() -> ItemDescription.of(description));
    var checkedLocation = errors.check(() -> ItemLocation.of(location));
    errors.throwIfAny();

    return new CalendarItem(
        id,
        checkedTitle,
        checkedType,
        timing,
        category == null ? null : category.id(),
        checkedType.countsTowardWorkload(countsTowardWorkload, category),
        checkedType.blocksAvailability(blocksAvailability, timing instanceof Timing.AllDay),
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
    var checkedType =
        change.type() == null ? type : errors.check(() -> ItemType.of(change.type().value()));
    // Without a known kind, the times are checked as the saved kind's.
    var newType = checkedType == null ? type : checkedType;
    var newTiming = timing;
    var sent = change.when();
    if (sent != null && !(sent.equals(When.of(timing)) && newType.fits(timing))) {
      newTiming = sent.read(newType, errors);
    } else if (!newType.fits(timing)) {
      errors.check(() -> {
        throw Failure.invalidField(
            "type", FieldError.Code.NOT_ALLOWED, "The times do not fit this kind");
      });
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
    var allDay = newTiming instanceof Timing.AllDay;
    // A setting is what was sent, which may be null to take it afresh. One that was not sent is
    // taken afresh when its reason changes, and is otherwise kept.
    var kindChanged = newType != type;
    var counts =
        change.countsTowardWorkload() != null
            ? change.countsTowardWorkload().value()
            : kindChanged || !Objects.equals(newCategoryId, categoryId)
                ? null
                : Boolean.valueOf(countsTowardWorkload);
    var blocks =
        change.blocksAvailability() != null
            ? change.blocksAvailability().value()
            : kindChanged || allDay != (timing instanceof Timing.AllDay)
                ? null
                : Boolean.valueOf(blocksAvailability);
    return new CalendarItem(
        id,
        newTitle,
        newType,
        newTiming,
        newCategoryId,
        newType.countsTowardWorkload(counts, category),
        newType.blocksAvailability(blocks, allDay),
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
        timing,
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
        && timing.equals(other.timing)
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

  public Timing timing() {
    return timing;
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
}
