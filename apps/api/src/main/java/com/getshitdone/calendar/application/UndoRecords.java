package com.getshitdone.calendar.application;

import com.getshitdone.shared.OwnerId;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * What changes and deletions replaced. Rows are copied and put back by the database itself, so that
 * a column added later is kept without a change here.
 *
 * <p>Whoever uses a record locks in this order: the record, then the category, then items by id.
 */
public interface UndoRecords {

  /** How long a record can be used. {@link UndoOffer} offers the person less. */
  Duration KEPT_FOR = Duration.ofSeconds(40);

  /** A record that can still be used, and when it was made. */
  record Found(UUID token, Instant madeAt) {}

  /**
   * @param undone whether it has been used already
   * @param categoryId the category that was deleted, or null
   * @param items by id
   */
  record Claimed(boolean undone, UUID categoryId, List<Item> items) {}

  /**
   * One item as it was.
   *
   * @param categoryId the category it was in, or null
   * @param mustBe the version it must still have, or null if it must still be missing
   * @param restoredVersion the version to give it
   */
  record Item(UUID id, UUID categoryId, Long mustBe, long restoredVersion) {}

  /**
   * Copies the rows as they are now. Call it before changing them.
   *
   * @param itemId the item being changed or deleted, or null when a category is being deleted
   * @param categoryId the category being deleted, or null
   * @param after each item's id with the version it will have, or null if it will be missing
   */
  void keep(
      OwnerId owner, UUID token, UUID itemId, UUID categoryId, Map<UUID, Long> after, Instant now);

  /** Holds the record until the transaction ends. Empty if this owner has no such record. */
  Optional<Claimed> claim(OwnerId owner, UUID token);

  /** Adds the deleted category again. Returns false if its name has been taken. */
  boolean restoreCategory(OwnerId owner, UUID token);

  /**
   * Puts an item back as it was, with its restored version. Only after locking it.
   *
   * @param categoryId the category to put it in, or null for none
   * @param exists whether there is a row to write over
   */
  void restoreItem(OwnerId owner, UUID token, Item item, UUID categoryId, boolean exists);

  void markUndone(OwnerId owner, UUID token);

  /** The unused record of the change that gave the item this version. */
  Optional<Found> findChange(OwnerId owner, UUID itemId, long version);

  /** The unused record of the deletion of the item at this version. */
  Optional<Found> findDeletion(OwnerId owner, UUID itemId, long version);

  /** Deletes this owner's records made before {@code cutoff}. Call it before locking anything. */
  void forget(OwnerId owner, Instant cutoff);
}
