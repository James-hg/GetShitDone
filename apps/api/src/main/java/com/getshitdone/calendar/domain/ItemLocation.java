package com.getshitdone.calendar.domain;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;
import java.util.regex.Pattern;

/** Where an item is: trimmed, on one line, and at most 255 characters. */
final class ItemLocation {

  private static final int MAX_LENGTH = 255;

  /** Control characters, line and paragraph separators, and halves of a character. */
  private static final Pattern UNPRINTABLE = Pattern.compile("[\\p{Cc}\\p{Cs}\\p{Zl}\\p{Zp}]");

  private ItemLocation() {}

  /** Null if there is none. */
  static String of(String raw) {
    var location = raw == null ? "" : raw.strip();
    if (location.codePointCount(0, location.length()) > MAX_LENGTH) {
      throw refused(FieldError.Code.TOO_LONG, "Use at most 255 characters");
    }
    if (UNPRINTABLE.matcher(location).find()) {
      throw refused(
          FieldError.Code.INVALID_FORMAT, "Remove line breaks and other hidden characters");
    }
    return location.isEmpty() ? null : location;
  }

  private static Failure refused(FieldError.Code code, String message) {
    return Failure.invalidField("location", code, message);
  }
}
