package com.getshitdone.onboarding.infrastructure;

import com.getshitdone.onboarding.application.OnboardingProgressRepository;
import com.getshitdone.shared.OwnerId;
import jakarta.persistence.EntityManager;
import org.springframework.stereotype.Component;

@Component
class JpaOnboardingProgressRepository implements OnboardingProgressRepository {

  private final EntityManager entities;

  JpaOnboardingProgressRepository(EntityManager entities) {
    this.entities = entities;
  }

  @Override
  public void insert(OwnerId owner) {
    entities.persist(new OnboardingProgressEntity(owner.value()));
  }
}
