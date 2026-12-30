package com.getshitdone.calendar.domain;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;
import java.text.Normalizer;
import java.util.regex.Pattern;

/** The name of a category: in Unicode NFC, trimmed, and 1 to 50 characters. */
public final class CategoryName {

  private static final int MAX_LENGTH = 50;

  /** Control characters, and halves of a character. PostgreSQL cannot store some of them. */
  private static final Pattern UNPRINTABLE = Pattern.compile("[\\p{Cc}\\p{Cs}]");

  private final String value;

  private CategoryName(String value) {
    this.value = value;
  }

  public static CategoryName of(String raw) {
    var name = raw == null ? "" : Normalizer.normalize(raw, Normalizer.Form.NFC).strip();
    if (name.isEmpty()) {
      throw refused(FieldError.Code.REQUIRED, "Enter a name");
    }
    if (name.codePointCount(0, name.length()) > MAX_LENGTH) {
      throw refused(FieldError.Code.TOO_LONG, "Use at most 50 characters");
    }
    if (UNPRINTABLE.matcher(name).find()) {
      throw refused(
          FieldError.Code.INVALID_FORMAT, "Remove line breaks and other hidden characters");
    }
    return new CategoryName(name);
  }

  public String value() {
    return value;
  }

  @Override
  public String toString() {
    return value;
  }

  private static Failure refused(FieldError.Code code, String message) {
    return Failure.invalidField("name", code, message);
  }
}
