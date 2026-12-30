package com.getshitdone.calendar.application;

import com.getshitdone.calendar.domain.CalendarItem;
import com.getshitdone.shared.OwnerId;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/** Every method is limited to one owner. There is deliberately no lookup by id alone. */
public interface ItemRepository {

  /**
   * Adds an item and writes it to the database at once. Returns the item as stored, or empty if its
   * category no longer exists, after which the transaction can only be rolled back.
   */
  Optional<CalendarItem> insert(OwnerId owner, CalendarItem item, Instant createdAt);

  /** Empty means that this owner has no such item. */
  Optional<CalendarItem> find(OwnerId owner, UUID id);

  /** Removes the category from its items, and raises their versions. */
  void detachCategory(OwnerId owner, UUID categoryId);
}
