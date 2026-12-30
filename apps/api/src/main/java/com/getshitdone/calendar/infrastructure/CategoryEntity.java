package com.getshitdone.calendar.infrastructure;

import com.getshitdone.calendar.domain.Category;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "categories")
class CategoryEntity {

  @Id private UUID id;
  private UUID ownerId;
  private String name;
  private String color;
  private boolean countsTowardWorkload;
  private Instant createdAt;

  /** For JPA. */
  protected CategoryEntity() {}

  CategoryEntity(UUID ownerId, Category category, Instant createdAt) {
    this.id = category.id();
    this.ownerId = ownerId;
    this.name = category.name();
    this.color = category.color();
    this.countsTowardWorkload = category.countsTowardWorkload();
    this.createdAt = createdAt;
  }

  Category toCategory() {
    return new Category(id, name, color, countsTowardWorkload);
  }
}
