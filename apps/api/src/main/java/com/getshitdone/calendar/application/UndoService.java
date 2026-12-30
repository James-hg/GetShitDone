package com.getshitdone.calendar.application;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.OwnerId;
import java.time.Clock;
import java.util.HashSet;
import java.util.Objects;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Puts back what a change or a deletion replaced. */
@Service
public class UndoService {

  private final UndoRecords undos;
  private final CategoryRepository categories;
  private final ItemRepository items;
  private final Clock clock;

  UndoService(UndoRecords undos, CategoryRepository categories, ItemRepository items, Clock clock) {
    this.undos = undos;
    this.categories = categories;
    this.items = items;
    this.clock = clock;
  }

  /**
   * Everything goes back, or nothing does. Using a token again changes nothing.
   *
   * @throws Failure {@code UNDO_UNAVAILABLE} if the token is unknown, too old or another owner's,
   *     or something it covers has changed since. The answer does not say which.
   */
  @Transactional
  public void undo(OwnerId owner, UUID token) {
    undos.forget(owner, clock.instant().minus(UndoRecords.KEPT_FOR));
    var record = undos.claim(owner, token).orElseThrow(UndoService::unavailable);
    if (record.undone()) {
      return;
    }
    if (record.categoryId() != null && !undos.restoreCategory(owner, token)) {
      throw unavailable();
    }
    // Every category before any item. One that has gone leaves its item without a category.
    var held = new HashSet<UUID>();
    for (var item : record.items()) {
      var category = item.categoryId();
      if (category != null
          && !held.contains(category)
          && categories.hold(owner, category).isPresent()) {
        held.add(category);
      }
    }
    for (var item : record.items()) {
      var version = items.lock(owner, item.id()).map(current -> current.version()).orElse(null);
      if (!Objects.equals(version, item.mustBe())) {
        throw unavailable();
      }
    }
    for (var item : record.items()) {
      var category = held.contains(item.categoryId()) ? item.categoryId() : null;
      undos.restoreItem(owner, token, item, category, item.mustBe() != null);
    }
    undos.markUndone(owner, token);
  }

  private static Failure unavailable() {
    return new Failure(Failure.Kind.CONFLICT, "UNDO_UNAVAILABLE");
  }
}
