package com.getshitdone.calendar.web;

import com.getshitdone.calendar.domain.CalendarItem;
import java.time.format.DateTimeFormatter;
import java.util.UUID;

/** {@code Item} in the contract. */
record ItemResponse(
    UUID id,
    String type,
    String title,
    String timezone,
    String startLocal,
    String endLocal,
    String startAt,
    String endAt,
    UUID categoryId,
    boolean countsTowardWorkload,
    boolean blocksAvailability,
    String description,
    String location,
    long version) {

  private static final DateTimeFormatter TO_THE_MINUTE =
      DateTimeFormatter.ofPattern("uuuu-MM-dd'T'HH:mm");

  static ItemResponse of(CalendarItem item) {
    var zone = item.start().zone();
    var range = item.range();
    var start = range.start().atZone(zone);
    var end = range.end().atZone(zone);
    return new ItemResponse(
        item.id(),
        item.type().name(),
        item.title(),
        zone.getId(),
        // As stored, even if a change of rules now skips it. The end follows from the duration.
        TO_THE_MINUTE.format(item.start().local()),
        TO_THE_MINUTE.format(item.endLocal()),
        DateTimeFormatter.ISO_OFFSET_DATE_TIME.format(start),
        DateTimeFormatter.ISO_OFFSET_DATE_TIME.format(end),
        item.categoryId(),
        item.countsTowardWorkload(),
        item.blocksAvailability(),
        item.description(),
        item.location(),
        item.version());
  }

  /** Titles are private, so they stay out of logs. */
  @Override
  public String toString() {
    return "ItemResponse[id=" + id + "]";
  }
}
