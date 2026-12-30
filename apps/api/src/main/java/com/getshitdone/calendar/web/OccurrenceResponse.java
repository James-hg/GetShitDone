package com.getshitdone.calendar.web;

import com.getshitdone.calendar.Occurrence;
import java.time.format.DateTimeFormatter;
import java.util.UUID;

/** {@code Occurrence} in the contract. */
record OccurrenceResponse(
    UUID itemId,
    String occurrenceKey,
    String type,
    String title,
    UUID categoryId,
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
        WITH_OFFSET.format(occurrence.startAt()),
        WITH_OFFSET.format(occurrence.endAt()),
        occurrence.timezone().getId(),
        TO_THE_MINUTE.format(occurrence.startLocal()),
        TO_THE_MINUTE.format(occurrence.endLocal()),
        occurrence.location(),
        occurrence.version());
  }

  /** Titles are private, so they stay out of logs. */
  @Override
  public String toString() {
    return "OccurrenceResponse[itemId=" + itemId + "]";
  }
}
