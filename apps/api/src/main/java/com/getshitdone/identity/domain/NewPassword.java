package com.getshitdone.identity.domain;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;

/** A password that may be set on an account. It is converted to Unicode NFC and never trimmed. */
public final class NewPassword {

  private static final int MIN_CHARACTERS = 15;

  /** bcrypt ignores anything longer, so a longer password is refused rather than cut. */
  private static final int MAX_BYTES = 72;

  private final String value;

  private NewPassword(String value) {
    this.value = value;
  }

  public static NewPassword of(String raw) {
    if (raw == null || raw.isEmpty()) {
      throw refused(FieldError.Code.REQUIRED, "Enter a password");
    }
    // The same accented letter can be typed as different characters on different devices.
    var password = Normalizer.normalize(raw, Normalizer.Form.NFC);
    if (password.codePointCount(0, password.length()) < MIN_CHARACTERS) {
      throw refused(FieldError.Code.TOO_SHORT, "Use at least 15 characters");
    }
    if (password.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) {
      throw refused(
          FieldError.Code.TOO_LONG,
          "Use a shorter password. Accented letters and symbols count for more than one");
    }
    return new NewPassword(password);
  }

  public String value() {
    return value;
  }

  @Override
  public String toString() {
    return "NewPassword[redacted]";
  }

  private static Failure refused(FieldError.Code code, String message) {
    return Failure.invalidField("password", code, message);
  }
}
