package com.getshitdone.calendar.domain;

import java.time.LocalDateTime;
import java.util.UUID;

/**
 * What a person asked to change, not yet checked. A null component was not sent, and stays as it
 * is. One that was sent holds what was sent, which may be null.
 */
public record ItemChange(
    Given<String> title,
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

  /** Titles are private, so they stay out of logs. */
  @Override
  public String toString() {
    return "ItemChange[redacted]";
  }
}
