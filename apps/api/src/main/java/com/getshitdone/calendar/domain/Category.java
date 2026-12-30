package com.getshitdone.calendar.domain;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;
import java.util.UUID;

/**
 * A category. Its name and color have passed {@link CategoryName} and {@link CategoryColor}.
 *
 * @param countsTowardWorkload what a new item in this category starts with
 */
public record Category(UUID id, String name, String color, boolean countsTowardWorkload) {

  /** A new category must say. A missing answer must not quietly become "no". */
  public static boolean requireWorkload(Boolean countsTowardWorkload) {
    if (countsTowardWorkload == null) {
      throw Failure.invalidField(
          "countsTowardWorkload",
          FieldError.Code.REQUIRED,
          "Say whether this counts toward your workload");
    }
    return countsTowardWorkload;
  }
}
