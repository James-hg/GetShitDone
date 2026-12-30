package com.getshitdone.preferences.infrastructure;

import com.getshitdone.preferences.application.PreferencesRepository;
import com.getshitdone.preferences.domain.AccountZone;
import com.getshitdone.shared.OwnerId;
import jakarta.persistence.EntityManager;
import java.util.Optional;
import org.springframework.stereotype.Component;

@Component
class JpaPreferencesRepository implements PreferencesRepository {

  private final EntityManager entities;

  JpaPreferencesRepository(EntityManager entities) {
    this.entities = entities;
  }

  @Override
  public void insert(OwnerId owner, AccountZone zone) {
    entities.persist(new UserPreferencesEntity(owner.value(), zone.value()));
  }

  @Override
  public Optional<String> findZone(OwnerId owner) {
    return Optional.ofNullable(entities.find(UserPreferencesEntity.class, owner.value()))
        .map(UserPreferencesEntity::timezone);
  }

  @Override
  public boolean updateZone(OwnerId owner, AccountZone zone) {
    return entities
            .createQuery(
                "update UserPreferencesEntity p set p.timezone = :timezone"
                    + " where p.ownerId = :owner")
            .setParameter("timezone", zone.value())
            .setParameter("owner", owner.value())
            .executeUpdate()
        > 0;
  }
}
