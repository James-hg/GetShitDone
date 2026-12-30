package com.getshitdone.calendar.domain;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * When an item is. It has one of three shapes. Code that handles them switches over all three
 * without a default, so that the compiler refuses code which forgets one.
 */
public sealed interface Timing {

  /** A start and an end on the clock of one zone. */
  record Timed(SourceTime start, Duration length) implements Timing {

    public Timed {
      if (!length.isPositive()) {
        throw new IllegalArgumentException("A length is more than nothing");
      }
    }

    /** The instants it covers, by the clock rules of now. */
    public TimedRange range() {
      var from = start.instant();
      return new TimedRange(from, from.plus(length));
    }

    /** The clock reading in its own zone at which it ends. It follows from the length. */
    public LocalDateTime endLocal() {
      return LocalDateTime.ofInstant(range().end(), start.zone());
    }
  }

  /** One moment on the clock of one zone, for a reminder. */
  record Point(SourceTime at) implements Timing {}

  /**
   * Whole days in no zone: 5 January is 5 January everywhere.
   *
   * @param end the day after the last one
   */
  record AllDay(LocalDate start, LocalDate end) implements Timing {

    public AllDay {
      if (!end.isAfter(start)) {
        throw new IllegalArgumentException("Whole days hold at least one");
      }
    }
  }
}
