package com.getshitdone.calendar.domain;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

/**
 * What a screen may ask for at once. Not every reader of the calendar is a screen: a feed needs
 * more, and sets its own limits.
 */
public final class ScreenRange {

  private static final int MAX_DAYS = 62;

  public static final int MAX_RESULTS = 5000;

  private ScreenRange() {}

  /**
   * @param to the date after the last one
   * @throws Failure {@code OUT_OF_RANGE} on {@code to}, unless there are 1 to 62 days
   */
  public static void requireDays(LocalDate from, LocalDate to) {
    var days = ChronoUnit.DAYS.between(from, to);
    if (days < 1 || days > MAX_DAYS) {
      throw Failure.invalidField("to", FieldError.Code.OUT_OF_RANGE, "Ask for 1 to 62 days");
    }
  }
}
