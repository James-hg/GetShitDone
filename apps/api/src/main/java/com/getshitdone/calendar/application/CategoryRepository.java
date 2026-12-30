package com.getshitdone.calendar.application;

import com.getshitdone.calendar.domain.Category;
import com.getshitdone.shared.OwnerId;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Every method is limited to one owner. There is deliberately no lookup by id alone. */
public interface CategoryRepository {

  enum Update {
    SAVED,
    NAME_TAKEN,
    NOT_FOUND
  }

  /** By name, ignoring case. */
  List<Category> list(OwnerId owner);

  /** Empty means that this owner has no such category. */
  Optional<Category> find(OwnerId owner, UUID id);

  /**
   * Adds a category and writes it to the database at once. Returns false if the owner already has
   * the name, after which the transaction can only be rolled back.
   */
  boolean insert(OwnerId owner, Category category, Instant createdAt);

  /** After {@code NAME_TAKEN} the transaction can only be rolled back. */
  Update update(OwnerId owner, Category category);

  /**
   * Holds the category until the transaction ends, so that no item can join it meanwhile. Returns
   * false if this owner has no such category.
   */
  boolean lock(OwnerId owner, UUID id);

  /**
   * Keeps the category from being deleted until the transaction ends, so that an item may join it.
   * Take it before locking any item. Empty means that this owner has no such category.
   */
  Optional<Category> hold(OwnerId owner, UUID id);

  /** Returns false if this owner has no such category. */
  boolean delete(OwnerId owner, UUID id);
}
