package com.getshitdone.calendar.web;

import com.getshitdone.calendar.Occurrence;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.temporal.TemporalAccessor;
import java.util.UUID;

/** {@code Occurrence} in the contract. */
record OccurrenceResponse(
    UUID itemId,
    String occurrenceKey,
    String type,
    String title,
    UUID categoryId,
    boolean allDay,
    String startDate,
    String endDate,
    String startAt,
    String endAt,
    String timezone,
    String startLocal,
    String endLocal,
    String location,
    long version) {

  private static final DateTimeFormatter TO_THE_MINUTE =
      DateTimeFormatter.ofPattern("uuuu-MM-dd'T'HH:mm");

  // "xxx" writes +00:00 where the ISO formatter would write Z.
  private static final DateTimeFormatter WITH_OFFSET =
      DateTimeFormatter.ofPattern("uuuu-MM-dd'T'HH:mm:ssxxx");

  static OccurrenceResponse of(Occurrence occurrence) {
    return new OccurrenceResponse(
        occurrence.itemId(),
        occurrence.occurrenceKey(),
        occurrence.type(),
        occurrence.title(),
        occurrence.categoryId(),
        occurrence.allDay(),
        text(occurrence.startDate()),
        text(occurrence.endDate()),
        written(WITH_OFFSET, occurrence.startAt()),
        written(WITH_OFFSET, occurrence.endAt()),
        occurrence.timezone() == null ? null : occurrence.timezone().getId(),
        written(TO_THE_MINUTE, occurrence.startLocal()),
        written(TO_THE_MINUTE, occurrence.endLocal()),
        occurrence.location(),
        occurrence.version());
  }

  private static String text(LocalDate date) {
    return date == null ? null : date.toString();
  }

  private static String written(DateTimeFormatter format, TemporalAccessor time) {
    return time == null ? null : format.format(time);
  }

  /** Titles are private, so they stay out of logs. */
  @Override
  public String toString() {
    return "OccurrenceResponse[itemId=" + itemId + "]";
  }
}
