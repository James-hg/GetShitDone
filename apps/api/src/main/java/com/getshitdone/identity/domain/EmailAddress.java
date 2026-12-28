package com.getshitdone.identity.domain;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;
import java.util.Locale;
import java.util.regex.Pattern;

/** A trimmed, lowercase email address. {@link #of} is the only place that normalizes one. */
public final class EmailAddress {

  private static final int MAX_LENGTH = 254;

  /** Text, one {@code @}, text. No spaces, and nothing invisible or unprintable. */
  private static final Pattern SHAPE =
      Pattern.compile("[^@\\p{IsWhite_Space}\\p{C}]+@[^@\\p{IsWhite_Space}\\p{C}]+");

  private final String value;

  private EmailAddress(String value) {
    this.value = value;
  }

  public static EmailAddress of(String raw) {
    var email = raw == null ? "" : raw.strip().toLowerCase(Locale.ROOT);
    if (email.isEmpty()) {
      throw refused(FieldError.Code.REQUIRED, "Enter your email address");
    }
    if (email.codePointCount(0, email.length()) > MAX_LENGTH) {
      throw refused(FieldError.Code.TOO_LONG, "Use at most 254 characters");
    }
    if (!SHAPE.matcher(email).matches()) {
      throw refused(FieldError.Code.INVALID_FORMAT, "Enter a valid email address");
    }
    return new EmailAddress(email);
  }

  public String value() {
    return value;
  }

  @Override
  public boolean equals(Object other) {
    return other instanceof EmailAddress address && address.value.equals(value);
  }

  @Override
  public int hashCode() {
    return value.hashCode();
  }

  @Override
  public String toString() {
    return value;
  }

  private static Failure refused(FieldError.Code code, String message) {
    return Failure.invalidField("email", code, message);
  }
}
