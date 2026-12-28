package com.getshitdone.onboarding.infrastructure;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "onboarding_progress")
class OnboardingProgressEntity {

  @Id private UUID ownerId;
  private Instant completedAt;

  /** For JPA. */
  protected OnboardingProgressEntity() {}

  OnboardingProgressEntity(UUID ownerId) {
    this.ownerId = ownerId;
  }
}
