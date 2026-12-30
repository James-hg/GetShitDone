package com.getshitdone.calendar.domain;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;
import java.util.regex.Pattern;

/** Plain text of an item: trimmed, line breaks as {@code \n}, and at most 5,000 characters. */
final class ItemDescription {

  private static final int MAX_LENGTH = 5000;

  private static final Pattern LINE_BREAK = Pattern.compile("\\R");

  /** Control characters other than the line break and the tab, and halves of a character. */
  private static final Pattern UNPRINTABLE = Pattern.compile("[\\p{Cc}\\p{Cs}&&[^\n\t]]");

  private ItemDescription() {}

  /** Null if there is none. */
  static String of(String raw) {
    if (raw == null) {
      return null;
    }
    var text = LINE_BREAK.matcher(raw).replaceAll("\n").strip();
    if (text.codePointCount(0, text.length()) > MAX_LENGTH) {
      throw refused(FieldError.Code.TOO_LONG, "Use at most 5,000 characters");
    }
    if (UNPRINTABLE.matcher(text).find()) {
      throw refused(FieldError.Code.INVALID_FORMAT, "Remove hidden characters");
    }
    return text.isEmpty() ? null : text;
  }

  private static Failure refused(FieldError.Code code, String message) {
    return Failure.invalidField("description", code, message);
  }
}
