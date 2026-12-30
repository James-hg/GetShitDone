package com.getshitdone.calendar;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.UUID;

/**
 * One appearance of an item between two dates.
 *
 * @param occurrenceKey tells the occurrences of one item apart
 * @param type the item's type, such as {@code EVENT}
 * @param categoryId null if the item has none, as is {@code location}
 * @param version the item's version, which a change must name
 * @param allDay whether it is whole days in no zone. It then has its two dates and no times
 * @param endDate the day after the last one
 * @param startAt in the zone of the window that was asked for, as is {@code endAt}, which is null
 *     for a reminder at a time
 * @param timezone the item's own zone, in which {@code startLocal} and {@code endLocal} are read
 */
public record Occurrence(
    UUID itemId,
    String occurrenceKey,
    String type,
    String title,
    UUID categoryId,
    boolean allDay,
    LocalDate startDate,
    LocalDate endDate,
    ZonedDateTime startAt,
    ZonedDateTime endAt,
    ZoneId timezone,
    LocalDateTime startLocal,
    LocalDateTime endLocal,
    String location,
    long version) {

  /** Titles are private, so they stay out of logs. */
  @Override
  public String toString() {
    return "Occurrence[itemId=" + itemId + "]";
  }
}
