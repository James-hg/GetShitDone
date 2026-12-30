package com.getshitdone.shared;

import java.time.ZoneId;

/**
 * A time zone given by region name, such as {@code America/Vancouver}. {@link #of} is the only
 * place a zone name is checked.
 */
public record RegionZone(ZoneId zone) {

  /** A refusal is about the field {@code timezone}. */
  public static RegionZone of(String raw) {
    return of(raw, "timezone");
  }

  /** As {@link #of(String)}, for a request that calls the field something else. */
  public static RegionZone of(String raw, String field) {
    if (raw == null || raw.isBlank()) {
      throw refused(field, FieldError.Code.REQUIRED, "Enter a time zone");
    }
    // Not ZoneId.of alone, which also accepts offsets such as +02:00. These have no clock-change
    // rules.
    if (!ZoneId.getAvailableZoneIds().contains(raw)) {
      throw refused(field, FieldError.Code.INVALID_FORMAT, "Choose a time zone from the list");
    }
    return new RegionZone(ZoneId.of(raw));
  }

  /** The name as it was sent. */
  public String name() {
    return zone.getId();
  }

  private static Failure refused(String field, FieldError.Code code, String message) {
    return Failure.invalidField(field, code, message);
  }
}
