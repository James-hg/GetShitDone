package com.getshitdone.calendar.domain;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;
import java.util.Locale;
import java.util.regex.Pattern;

/** A color written {@code #rrggbb}, the form the browser's color picker needs. */
public final class CategoryColor {

  private static final Pattern SHAPE = Pattern.compile("#[0-9a-fA-F]{6}");

  private final String value;

  private CategoryColor(String value) {
    this.value = value;
  }

  public static CategoryColor of(String raw) {
    if (raw == null || raw.isBlank()) {
      throw refused(FieldError.Code.REQUIRED, "Choose a color");
    }
    if (!SHAPE.matcher(raw).matches()) {
      throw refused(FieldError.Code.INVALID_FORMAT, "Use a color such as #2563eb");
    }
    return new CategoryColor(raw.toLowerCase(Locale.ROOT));
  }

  public String value() {
    return value;
  }

  @Override
  public String toString() {
    return value;
  }

  private static Failure refused(FieldError.Code code, String message) {
    return Failure.invalidField("color", code, message);
  }
}
