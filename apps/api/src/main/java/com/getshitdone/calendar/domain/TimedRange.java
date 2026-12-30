package com.getshitdone.calendar.domain;

import java.time.Instant;

/** From one instant to a later one. */
public record TimedRange(Instant start, Instant end) {

  public TimedRange {
    if (!end.isAfter(start)) {
      throw new IllegalArgumentException("A range ends after it starts");
    }
  }

  /**
   * Whether it shares any time with what runs from {@code from} to {@code to}. A range that only
   * touches, ending at {@code from} or starting at {@code to}, does not.
   */
  public boolean overlaps(Instant from, Instant to) {
    return start.isBefore(to) && end.isAfter(from);
  }
}
