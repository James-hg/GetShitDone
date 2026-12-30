package com.getshitdone.calendar.domain;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;
import java.util.regex.Pattern;

/** The title of an item: trimmed, and 1 to 255 characters. */
final class ItemTitle {

  private static final int MAX_LENGTH = 255;

  /** Control characters, line and paragraph separators, and halves of a character. */
  private static final Pattern UNPRINTABLE = Pattern.compile("[\\p{Cc}\\p{Cs}\\p{Zl}\\p{Zp}]");

  private ItemTitle() {}

  static String of(String raw) {
    var title = raw == null ? "" : raw.strip();
    if (title.isEmpty()) {
      throw refused(FieldError.Code.REQUIRED, "Enter a title");
    }
    if (title.codePointCount(0, title.length()) > MAX_LENGTH) {
      throw refused(FieldError.Code.TOO_LONG, "Use at most 255 characters");
    }
    if (UNPRINTABLE.matcher(title).find()) {
      throw refused(
          FieldError.Code.INVALID_FORMAT, "Remove line breaks and other hidden characters");
    }
    return title;
  }

  private static Failure refused(FieldError.Code code, String message) {
    return Failure.invalidField("title", code, message);
  }
}
