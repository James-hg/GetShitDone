package com.getshitdone.calendar.domain;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;

/**
 * A clock reading in a zone, as a person typed it. This is what is stored (ADR 0002). The offset
 * only chooses between the two times of a repeated hour.
 */
public record SourceTime(LocalDateTime local, ZoneId zone, ZoneOffset offset) {

  private static final DateTimeFormatter TO_THE_MINUTE =
      DateTimeFormatter.ofPattern("uuuu-MM-dd'T'HH:mm");

  /**
   * For a time that a person is typing now. A time that happens twice means the earlier one.
   *
   * @throws Failure {@code TIME_DOES_NOT_EXIST}, on the field {@code local}, with a later time that
   *     exists, if the clocks skip this one
   */
  public static SourceTime of(LocalDateTime local, ZoneId zone) {
    var rules = zone.getRules();
    var transition = rules.getTransition(local);
    if (transition != null && transition.isGap()) {
      var later = local.plus(transition.getDuration());
      throw Failure.invalidFields(
          List.of(
              new FieldError(
                  "local",
                  FieldError.Code.TIME_DOES_NOT_EXIST,
                  "The clocks skip this time",
                  TO_THE_MINUTE.format(later))));
    }
    // In a repeated hour, the first offset gives the earlier instant.
    return new SourceTime(local, zone, rules.getValidOffsets(local).getFirst());
  }

  /**
   * Never fails, even if the clock rules changed after this was saved: it is used to show a
   * calendar, when nobody can answer a question. A time that is now skipped moves forward.
   */
  public Instant instant() {
    return ZonedDateTime.ofLocal(local, zone, offset).toInstant();
  }
}
