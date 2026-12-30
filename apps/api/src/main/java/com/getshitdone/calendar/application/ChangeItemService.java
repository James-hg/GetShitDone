package com.getshitdone.calendar.application;

import com.getshitdone.calendar.domain.CalendarItem;
import com.getshitdone.calendar.domain.Category;
import com.getshitdone.calendar.domain.ItemChange;
import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;
import com.getshitdone.shared.OwnerId;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Collections;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Changes and deletes items, never from a version that has been replaced. */
@Service
public class ChangeItemService {

  /**
   * @param item as it is now
   * @param undo what undoes the change, empty if there is nothing to offer
   */
  public record Changed(CalendarItem item, Optional<UndoOffer> undo) {}

  private final ItemRepository items;
  private final CategoryRepository categories;
  private final UndoRecords undos;
  private final Clock clock;

  ChangeItemService(
      ItemRepository items, CategoryRepository categories, UndoRecords undos, Clock clock) {
    this.items = items;
    this.categories = categories;
    this.undos = undos;
    this.clock = clock;
  }

  /**
   * A change that leaves nothing different succeeds whatever the version, so that sending a change
   * again after a lost answer is safe.
   *
   * @param version the version that the change was made from
   * @throws Failure {@code NOT_FOUND}, {@code CHANGED_SINCE} or {@code INVALID_FIELDS}
   */
  @Transactional
  public Changed change(OwnerId owner, UUID id, long version, ItemChange change) {
    var now = forgetOld(owner);
    // The category before the item: the other order deadlocks with deleting the category.
    var joined =
        change.categoryId() == null || change.categoryId().value() == null
            ? Optional.<Category>empty()
            : categories.hold(owner, change.categoryId().value());
    var current = items.lock(owner, id).orElseThrow(ChangeItemService::notFound);

    CalendarItem changed;
    try {
      changed = current.changed(change, categoryAfter(owner, current, change, joined));
    } catch (Failure failure) {
      // The person has to look at the item again anyway.
      throw version != current.version() ? changedSince() : failure;
    }

    if (changed.sameAs(current)) {
      // A repeat of the last change, whose answer was lost, gets what is left of that change's
      // undo.
      var undo =
          version == current.version() - 1
              ? undos.findChange(owner, id, current.version()).flatMap(this::stillOffered)
              : Optional.<UndoOffer>empty();
      return new Changed(current, undo);
    }
    if (version != current.version()) {
      throw changedSince();
    }
    var token = UUID.randomUUID();
    var next = current.version() + 1;
    undos.keep(owner, token, id, null, Collections.singletonMap(id, next), now);
    var saved = items.update(owner, changed.atVersion(next));
    return new Changed(saved, Optional.of(UndoOffer.fresh(token)));
  }

  /**
   * Deleting again from the same version, while it can still be undone, gives the same token with
   * the time that is left, and never less than a second.
   *
   * @return what undoes it
   * @throws Failure {@code NOT_FOUND} or {@code CHANGED_SINCE}
   */
  @Transactional
  public UndoOffer delete(OwnerId owner, UUID id, long version) {
    var now = forgetOld(owner);
    var current = items.lock(owner, id);
    if (current.isEmpty()) {
      var found = undos.findDeletion(owner, id, version).orElseThrow(ChangeItemService::notFound);
      // A deletion always answers with an undo, so the last one is offered for a second.
      return new UndoOffer(found.token(), Math.max(1, secondsLeft(found)));
    }
    if (version != current.get().version()) {
      throw changedSince();
    }
    var token = UUID.randomUUID();
    // Not Map.of, which refuses the null that means "missing".
    undos.keep(owner, token, id, null, Collections.singletonMap(id, null), now);
    items.delete(owner, id);
    return UndoOffer.fresh(token);
  }

  /** Empty once the whole offer has passed. */
  private Optional<UndoOffer> stillOffered(UndoRecords.Found found) {
    var left = secondsLeft(found);
    return left < 1 ? Optional.empty() : Optional.of(new UndoOffer(found.token(), left));
  }

  private int secondsLeft(UndoRecords.Found found) {
    return UndoOffer.secondsLeft(found.madeAt(), now());
  }

  /** As precise as the database, so that a stored time does not come back rounded. */
  private Instant now() {
    return clock.instant().truncatedTo(ChronoUnit.MICROS);
  }

  private Instant forgetOld(OwnerId owner) {
    var now = now();
    undos.forget(owner, now.minus(UndoRecords.KEPT_FOR));
    return now;
  }

  /** The category that the item will be in, or null for none. */
  private Category categoryAfter(
      OwnerId owner, CalendarItem current, ItemChange change, Optional<Category> joined) {
    if (change.categoryId() == null) {
      var kept = current.categoryId();
      return kept == null ? null : categories.find(owner, kept).orElseThrow();
    }
    if (change.categoryId().value() == null) {
      return null;
    }
    return joined.orElseThrow(() ->
        Failure.invalidField("categoryId", FieldError.Code.UNKNOWN, "Choose another category"));
  }

  private static Failure notFound() {
    return new Failure(Failure.Kind.NOT_FOUND, "NOT_FOUND");
  }

  private static Failure changedSince() {
    return new Failure(Failure.Kind.OUT_OF_DATE, "CHANGED_SINCE");
  }
}
