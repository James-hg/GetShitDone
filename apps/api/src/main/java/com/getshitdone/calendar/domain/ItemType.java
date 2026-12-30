package com.getshitdone.calendar.domain;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;

/** All-day items and reminders arrive when their rules are designed. */
public enum ItemType {
  EVENT;

  static ItemType of(String raw) {
    if (raw == null || raw.isBlank()) {
      throw Failure.invalidField("type", FieldError.Code.REQUIRED, "Choose a type");
    }
    if (!raw.equals(EVENT.name())) {
      throw Failure.invalidField("type", FieldError.Code.INVALID_FORMAT, "Choose a known type");
    }
    return EVENT;
  }
}
