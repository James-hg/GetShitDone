package com.getshitdone.calendar;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Objects;

/**
 * Whole days as they pass in one zone: from the first moment of {@code from} up to, and not
 * including, the first moment of {@code to}.
 *
 * <p>Any number of days. How many may be asked for is each caller's own limit.
 */
public record DateWindow(LocalDate from, LocalDate to, ZoneId zone) {

  public DateWindow {
    Objects.requireNonNull(zone);
    if (!from.isBefore(to)) {
      throw new IllegalArgumentException("A window holds at least one day");
    }
  }

  public static DateWindow of(LocalDate from, LocalDate to, ZoneId zone) {
    return new DateWindow(from, to, zone);
  }

  /** The first moment of the window. Not always midnight: the clocks can skip it. */
  public Instant start() {
    return from.atStartOfDay(zone).toInstant();
  }

  /** The first moment after the window. */
  public Instant end() {
    return to.atStartOfDay(zone).toInstant();
  }
}
