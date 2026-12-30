package com.getshitdone.calendar.application;

import com.getshitdone.calendar.domain.CalendarItem;
import com.getshitdone.calendar.domain.Category;
import com.getshitdone.calendar.domain.IdempotencyKey;
import com.getshitdone.calendar.domain.When;
import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;
import com.getshitdone.shared.OwnerId;
import java.time.Clock;
import java.time.Duration;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Saves a new item exactly once for each key. */
@Service
public class CreateItemService {

  private static final Duration KEYS_KEPT_FOR = Duration.ofHours(24);

  private final RetryRecords retries;
  private final CategoryRepository categories;
  private final ItemRepository items;
  private final Clock clock;

  CreateItemService(
      RetryRecords retries, CategoryRepository categories, ItemRepository items, Clock clock) {
    this.retries = retries;
    this.categories = categories;
    this.items = items;
    this.clock = clock;
  }

  /**
   * On return the item and the record of its key are both committed. On any exception neither is.
   *
   * @throws Failure {@code ALREADY_SAVED} or {@code INVALID_FIELDS}
   */
  @Transactional
  public CalendarItem create(OwnerId owner, CreateItemCommand command, IdempotencyKey key) {
    var now = clock.instant();
    retries.forget(owner, now.minus(KEYS_KEPT_FOR));
    // First, so that sending again gets the first answer even if the category has gone since.
    return switch (retries.claim(owner, key, command.fingerprint(), now)) {
      case RetryRecords.Claim.Replay(var itemId) ->
          // Not saved anew if it has gone: sending again must not bring it back.
          items.find(owner, itemId).orElseThrow(CreateItemService::alreadySaved);
      case RetryRecords.Claim.Different() -> throw alreadySaved();
      case RetryRecords.Claim.New() -> {
        var saved = save(owner, command);
        retries.complete(owner, key, saved.id());
        yield saved;
      }
    };
  }

  private CalendarItem save(OwnerId owner, CreateItemCommand command) {
    var categoryId = command.categoryId().value();
    Category category =
        categoryId == null
            ? null
            : categories.find(owner, categoryId).orElseThrow(CreateItemService::unknownCategory);
    var item =
        CalendarItem.create(
            UUID.randomUUID(),
            command.type(),
            command.title(),
            new When(
                Boolean.TRUE.equals(command.allDay()),
                command.startDate().value(),
                command.endDate().value(),
                command.timezone(),
                command.startLocal().value(),
                command.endLocal().value()),
            category,
            command.countsTowardWorkload(),
            command.blocksAvailability(),
            command.description(),
            command.location());
    // Empty if the category was deleted since it was found.
    return items
        .insert(owner, item, clock.instant())
        .orElseThrow(CreateItemService::unknownCategory);
  }

  private static Failure alreadySaved() {
    return new Failure(Failure.Kind.CONFLICT, "ALREADY_SAVED");
  }

  private static Failure unknownCategory() {
    return Failure.invalidField("categoryId", FieldError.Code.UNKNOWN, "Choose another category");
  }
}
