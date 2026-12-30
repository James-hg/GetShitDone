package com.getshitdone.calendar.application;

import com.getshitdone.calendar.domain.Category;
import com.getshitdone.calendar.domain.CategoryColor;
import com.getshitdone.calendar.domain.CategoryName;
import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;
import com.getshitdone.shared.FieldErrors;
import com.getshitdone.shared.OwnerId;
import java.time.Clock;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** The categories of the person who is logged in. */
@Service
public class CategoryService {

  private final CategoryRepository categories;
  private final ItemRepository items;
  private final UndoRecords undos;
  private final Clock clock;

  CategoryService(
      CategoryRepository categories, ItemRepository items, UndoRecords undos, Clock clock) {
    this.categories = categories;
    this.items = items;
    this.undos = undos;
    this.clock = clock;
  }

  @Transactional
  public List<Category> list(OwnerId owner) {
    return categories.list(owner);
  }

  /**
   * @throws Failure {@code INVALID_FIELDS}
   */
  @Transactional
  public Category create(OwnerId owner, String name, String color, Boolean countsTowardWorkload) {
    var errors = new FieldErrors();
    var checkedName = errors.check(() -> CategoryName.of(name));
    var checkedColor = errors.check(() -> CategoryColor.of(color));
    var counts = errors.check(() -> Category.requireWorkload(countsTowardWorkload));
    errors.throwIfAny();

    var category =
        new Category(UUID.randomUUID(), checkedName.value(), checkedColor.value(), counts);
    // No check first: two requests at once would both pass it. The database decides.
    if (!categories.insert(owner, category, clock.instant())) {
      throw nameTaken();
    }
    return category;
  }

  /**
   * Changes what is not null.
   *
   * @throws Failure {@code NOT_FOUND} or {@code INVALID_FIELDS}
   */
  @Transactional
  public Category change(
      OwnerId owner, UUID id, String name, String color, Boolean countsTowardWorkload) {
    var current = categories.find(owner, id).orElseThrow(CategoryService::notFound);

    var errors = new FieldErrors();
    var newName = name == null ? current.name() : errors.check(() -> CategoryName.of(name).value());
    var newColor =
        color == null ? current.color() : errors.check(() -> CategoryColor.of(color).value());
    errors.throwIfAny();

    var changed =
        new Category(
            id,
            newName,
            newColor,
            countsTowardWorkload == null ? current.countsTowardWorkload() : countsTowardWorkload);
    return switch (categories.update(owner, changed)) {
      case SAVED -> changed;
      case NAME_TAKEN -> throw nameTaken();
      // Deleted since it was read.
      case NOT_FOUND -> throw notFound();
    };
  }

  /**
   * Deletes a category. Its items stay, without a category.
   *
   * @return what undoes it
   * @throws Failure {@code NOT_FOUND}
   */
  @Transactional
  public UndoOffer delete(OwnerId owner, UUID id) {
    var now = clock.instant();
    undos.forget(owner, now.minus(UndoRecords.KEPT_FOR));
    // Locked first, so that an item being saved is either seen below or finds no category.
    if (!categories.lock(owner, id)) {
      throw notFound();
    }
    var after = items.lockInCategory(owner, id);
    after.replaceAll((item, version) -> version + 1);
    var token = UUID.randomUUID();
    undos.keep(owner, token, null, id, after, now);
    items.detachCategory(owner, id);
    categories.delete(owner, id);
    return UndoOffer.fresh(token);
  }

  private static Failure nameTaken() {
    return Failure.invalidField(
        "name", FieldError.Code.ALREADY_USED, "You already have a category with this name");
  }

  private static Failure notFound() {
    return new Failure(Failure.Kind.NOT_FOUND, "NOT_FOUND");
  }
}
