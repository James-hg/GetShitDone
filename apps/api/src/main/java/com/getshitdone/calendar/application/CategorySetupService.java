package com.getshitdone.calendar.application;

import com.getshitdone.calendar.CategorySetup;
import com.getshitdone.calendar.domain.Category;
import com.getshitdone.shared.OwnerId;
import java.time.Clock;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
class CategorySetupService implements CategorySetup {

  private record Starter(String name, String color, boolean countsTowardWorkload) {}

  private static final List<Starter> STARTERS =
      List.of(
          new Starter("School", "#2563eb", true),
          new Starter("Work", "#b45309", true),
          new Starter("Personal", "#7c3aed", false),
          new Starter("Health", "#15803d", false));

  private final CategoryRepository categories;
  private final Clock clock;

  CategorySetupService(CategoryRepository categories, Clock clock) {
    this.categories = categories;
    this.clock = clock;
  }

  @Override
  @Transactional(propagation = Propagation.MANDATORY)
  public void createDefaults(OwnerId owner) {
    var now = clock.instant();
    for (var starter : STARTERS) {
      var category =
          new Category(
              UUID.randomUUID(), starter.name(), starter.color(), starter.countsTowardWorkload());
      if (!categories.insert(owner, category, now)) {
        throw new IllegalStateException("A new account already has categories");
      }
    }
  }
}
