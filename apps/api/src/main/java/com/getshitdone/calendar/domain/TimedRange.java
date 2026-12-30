package com.getshitdone.calendar.domain;

import java.time.Instant;

/** From one instant to a later one. */
public record TimedRange(Instant start, Instant end) {

  public TimedRange {
    if (!end.isAfter(start)) {
      throw new IllegalArgumentException("A range ends after it starts");
    }
  }
}
