package com.getshitdone.calendar.web;

import com.getshitdone.calendar.domain.CalendarItem;
import com.getshitdone.calendar.domain.SourceTime;
import com.getshitdone.calendar.domain.Timing;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.UUID;

/** {@code Item} in the contract. */
record ItemResponse(
    UUID id,
    String type,
    String title,
    boolean allDay,
    String startDate,
    String endDate,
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
    return switch (item.timing()) {
      case Timing.Timed timed -> timed(item, timed.start(), timed.endLocal(), timed.range().end());
      case Timing.Point(var at) -> timed(item, at, null, null);
      case Timing.AllDay(var start, var end) ->
          of(item, true, start.toString(), end.toString(), null, null, null, null, null);
    };
  }

  /** An end is null for a reminder at a time, both as a clock reading and as an instant. */
  private static ItemResponse timed(
      CalendarItem item, SourceTime start, LocalDateTime endLocal, Instant end) {
    var zone = start.zone();
    return of(
        item,
        false,
        null,
        null,
        zone.getId(),
        // As stored, even if a change of rules now skips it. The end follows from the length.
        TO_THE_MINUTE.format(start.local()),
        endLocal == null ? null : TO_THE_MINUTE.format(endLocal),
        DateTimeFormatter.ISO_OFFSET_DATE_TIME.format(start.instant().atZone(zone)),
        end == null ? null : DateTimeFormatter.ISO_OFFSET_DATE_TIME.format(end.atZone(zone)));
  }

  private static ItemResponse of(
      CalendarItem item,
      boolean allDay,
      String startDate,
      String endDate,
      String timezone,
      String startLocal,
      String endLocal,
      String startAt,
      String endAt) {
    return new ItemResponse(
        item.id(),
        item.type().name(),
        item.title(),
        allDay,
        startDate,
        endDate,
        timezone,
        startLocal,
        endLocal,
        startAt,
        endAt,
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
