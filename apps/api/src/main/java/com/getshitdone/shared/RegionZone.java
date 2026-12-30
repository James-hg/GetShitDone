package com.getshitdone.shared;

import java.time.ZoneId;

/**
 * A time zone given by region name, such as {@code America/Vancouver}. {@link #of} is the only
 * place a zone name is checked. A refusal is about the field {@code timezone}.
 */
public record RegionZone(ZoneId zone) {

  public static RegionZone of(String raw) {
    if (raw == null || raw.isBlank()) {
      throw refused(FieldError.Code.REQUIRED, "Enter a time zone");
    }
    // Not ZoneId.of alone, which also accepts offsets such as +02:00. These have no clock-change
    // rules.
    if (!ZoneId.getAvailableZoneIds().contains(raw)) {
      throw refused(FieldError.Code.INVALID_FORMAT, "Choose a time zone from the list");
    }
    return new RegionZone(ZoneId.of(raw));
  }

  /** The name as it was sent. */
  public String name() {
    return zone.getId();
  }

  private static Failure refused(FieldError.Code code, String message) {
    return Failure.invalidField("timezone", code, message);
  }
}
