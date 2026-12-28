package com.getshitdone.identity.domain;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;
import java.util.regex.Pattern;

/** The name a person is shown by: trimmed, and 1 to 100 characters. */
public final class DisplayName {

  private static final int MAX_LENGTH = 100;

  /** Control characters, and halves of a character. PostgreSQL cannot store some of them. */
  private static final Pattern UNPRINTABLE = Pattern.compile("[\\p{Cc}\\p{Cs}]");

  private final String value;

  private DisplayName(String value) {
    this.value = value;
  }

  public static DisplayName of(String raw) {
    var name = raw == null ? "" : raw.strip();
    if (name.isEmpty()) {
      throw refused(FieldError.Code.REQUIRED, "Enter a display name");
    }
    if (name.codePointCount(0, name.length()) > MAX_LENGTH) {
      throw refused(FieldError.Code.TOO_LONG, "Use at most 100 characters");
    }
    if (UNPRINTABLE.matcher(name).find()) {
      throw refused(
          FieldError.Code.INVALID_FORMAT, "Remove line breaks and other hidden characters");
    }
    return new DisplayName(name);
  }

  public String value() {
    return value;
  }

  @Override
  public String toString() {
    return value;
  }

  private static Failure refused(FieldError.Code code, String message) {
    return Failure.invalidField("displayName", code, message);
  }
}
