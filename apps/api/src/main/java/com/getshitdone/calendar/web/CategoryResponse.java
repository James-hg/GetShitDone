package com.getshitdone.calendar.web;

import com.getshitdone.calendar.domain.Category;
import java.util.UUID;

/** {@code Category} in the contract. */
record CategoryResponse(UUID id, String name, String color, boolean countsTowardWorkload) {

  static CategoryResponse of(Category category) {
    return new CategoryResponse(
        category.id(), category.name(), category.color(), category.countsTowardWorkload());
  }
}
