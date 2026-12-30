package com.getshitdone.preferences.domain;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;
import java.time.ZoneId;

/**
 * The time zone of an account: a region name such as {@code America/Vancouver}. {@link #of} is the
 * only place a zone name is checked.
 */
public final class AccountZone {

  private final String value;

  private AccountZone(String value) {
    this.value = value;
  }

  public static AccountZone of(String raw) {
    if (raw == null || raw.isBlank()) {
      throw refused(FieldError.Code.REQUIRED, "Enter a time zone");
    }
    // Not ZoneId.of, which also accepts offsets such as +02:00. These have no clock-change rules.
    if (!ZoneId.getAvailableZoneIds().contains(raw)) {
      throw refused(FieldError.Code.INVALID_FORMAT, "Choose a time zone from the list");
    }
    return new AccountZone(raw);
  }

  public String value() {
    return value;
  }

  @Override
  public String toString() {
    return value;
  }

  private static Failure refused(FieldError.Code code, String message) {
    return Failure.invalidField("timezone", code, message);
  }
}
