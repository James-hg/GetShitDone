package com.getshitdone.calendar.domain;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;

/** The kind of an item, which decides the shapes it can have and the settings that it fixes. */
public enum ItemType {
  EVENT,
  WORK_BLOCK,
  FREE_BLOCK,
  REMINDER;

  static ItemType of(String raw) {
    if (raw == null || raw.isBlank()) {
      throw Failure.invalidField("type", FieldError.Code.REQUIRED, "Choose a type");
    }
    for (var type : values()) {
      if (type.name().equals(raw)) {
        return type;
      }
    }
    throw Failure.invalidField("type", FieldError.Code.INVALID_FORMAT, "Choose a known type");
  }

  boolean mayBeAllDay() {
    return switch (this) {
      case EVENT, REMINDER -> true;
      case WORK_BLOCK, FREE_BLOCK -> false;
    };
  }

  /** Whether an item of this kind can be when this says. */
  boolean fits(Timing timing) {
    return switch (timing) {
      case Timing.Timed timed -> this != REMINDER;
      case Timing.Point point -> this == REMINDER;
      // A reminder is for one day.
      case Timing.AllDay(var start, var end) ->
          mayBeAllDay() && (this != REMINDER || end.equals(start.plusDays(1)));
    };
  }

  /**
   * @param stated what was said, or null to take the kind's own answer
   */
  boolean blocksAvailability(Boolean stated, boolean allDay) {
    return switch (this) {
      case EVENT -> stated != null ? stated : !allDay;
      case WORK_BLOCK, FREE_BLOCK -> true;
      case REMINDER -> false;
    };
  }

  /**
   * @param stated what was said, or null to take the category's setting, and then the kind's
   * @param category the item's category, or null for none
   */
  boolean countsTowardWorkload(Boolean stated, Category category) {
    return switch (this) {
      case EVENT, WORK_BLOCK -> {
        if (stated != null) {
          yield stated;
        }
        yield category != null ? category.countsTowardWorkload() : this == WORK_BLOCK;
      }
      case FREE_BLOCK, REMINDER -> false;
    };
  }
}
