package com.getshitdone.calendar.domain;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

/**
 * What a person asked to change, not yet checked. A null component was not sent, and stays as it
 * is. One that was sent holds what was sent, which may be null.
 */
public record ItemChange(
    Given<String> title,
    Given<String> type,
    Given<Boolean> allDay,
    Given<LocalDate> startDate,
    Given<LocalDate> endDate,
    Given<String> timezone,
    Given<LocalDateTime> startLocal,
    Given<LocalDateTime> endLocal,
    Given<UUID> categoryId,
    Given<Boolean> countsTowardWorkload,
    Given<Boolean> blocksAvailability,
    Given<String> description,
    Given<String> location) {

  /** A field that was sent. */
  public record Given<T>(T value) {}

  /**
   * The fields that say when, or null if none of them was sent. Sending any replaces them all, so
   * one that was not sent reads as omitted from a new item.
   */
  When when() {
    if (allDay == null
        && startDate == null
        && endDate == null
        && timezone == null
        && startLocal == null
        && endLocal == null) {
      return null;
    }
    return new When(
        Boolean.TRUE.equals(value(allDay)),
        value(startDate),
        value(endDate),
        value(timezone),
        value(startLocal),
        value(endLocal));
  }

  static <T> T value(Given<T> given) {
    return given == null ? null : given.value();
  }

  /** Titles are private, so they stay out of logs. */
  @Override
  public String toString() {
    return "ItemChange[redacted]";
  }
}
