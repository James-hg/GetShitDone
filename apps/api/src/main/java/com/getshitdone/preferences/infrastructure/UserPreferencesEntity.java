package com.getshitdone.preferences.infrastructure;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.UUID;

@Entity
@Table(name = "user_preferences")
class UserPreferencesEntity {

  @Id private UUID ownerId;
  private String timezone;

  /** For JPA. */
  protected UserPreferencesEntity() {}

  UserPreferencesEntity(UUID ownerId, String timezone) {
    this.ownerId = ownerId;
    this.timezone = timezone;
  }

  String timezone() {
    return timezone;
  }
}
