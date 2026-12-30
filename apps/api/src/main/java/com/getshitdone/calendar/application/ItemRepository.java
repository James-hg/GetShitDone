package com.getshitdone.calendar.application;

import com.getshitdone.calendar.domain.CalendarItem;
import com.getshitdone.shared.OwnerId;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Stream;

/** Every method is limited to one owner. There is deliberately no lookup by id alone. */
public interface ItemRepository {

  /**
   * Adds an item and writes it to the database at once. Returns the item as stored, or empty if its
   * category no longer exists, after which the transaction can only be rolled back.
   */
  Optional<CalendarItem> insert(OwnerId owner, CalendarItem item, Instant createdAt);

  /** Empty means that this owner has no such item. */
  Optional<CalendarItem> find(OwnerId owner, UUID id);

  /**
   * Reads the current item and holds it until the transaction ends. Empty means that this owner has
   * no such item. Read it through nothing else first in the same transaction.
   */
  Optional<CalendarItem> lock(OwnerId owner, UUID id);

  /**
   * Holds the items of a category until the transaction ends, taken by id, and returns the version
   * of each.
   */
  Map<UUID, Long> lockInCategory(OwnerId owner, UUID categoryId);

  /** Saves over an item, only after {@link #lock}. Returns the item as stored. */
  CalendarItem update(OwnerId owner, CalendarItem item);

  /** Only after {@link #lock}. */
  void delete(OwnerId owner, UUID id);

  /**
   * The items that could overlap the dates, in any zone: those that start before {@code to} plus
   * two days and end, by clock reading and duration, after {@code from} minus two days. Some do not
   * overlap, but none that does is missing. They come in no order, are read in steps as the stream
   * is used, and need the caller's transaction. The caller closes the stream.
   */
  Stream<CalendarItem> findNear(OwnerId owner, LocalDate from, LocalDate to);

  /** Removes the category from its items, and raises their versions. */
  void detachCategory(OwnerId owner, UUID categoryId);
}
