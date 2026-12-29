package com.getshitdone.identity.infrastructure;

import com.getshitdone.identity.application.UserRepository;
import com.getshitdone.identity.domain.Account;
import com.getshitdone.identity.domain.DisplayName;
import com.getshitdone.identity.domain.EmailAddress;
import com.getshitdone.shared.OwnerId;
import jakarta.persistence.EntityManager;
import java.time.Instant;
import java.util.Optional;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.stereotype.Component;

@Component
class JpaUserRepository implements UserRepository {

  private final EntityManager entities;

  JpaUserRepository(EntityManager entities) {
    this.entities = entities;
  }

  @Override
  public boolean existsByEmail(EmailAddress email) {
    return entities
            .createQuery("select count(u) from UserEntity u where u.email = :email", Long.class)
            .setParameter("email", email.value())
            .getSingleResult()
        > 0;
  }

  @Override
  public Optional<Account> findByEmail(EmailAddress email) {
    return entities
        .createQuery("select u from UserEntity u where u.email = :email", UserEntity.class)
        .setParameter("email", email.value())
        .getResultList()
        .stream()
        .findFirst()
        .map(UserEntity::toAccount);
  }

  @Override
  public Optional<Account> findById(OwnerId id) {
    return Optional.ofNullable(entities.find(UserEntity.class, id.value()))
        .map(UserEntity::toAccount);
  }

  @Override
  public boolean insert(
      OwnerId id,
      EmailAddress email,
      String passwordHash,
      DisplayName displayName,
      Instant createdAt) {
    try {
      entities.persist(
          new UserEntity(id.value(), email.value(), passwordHash, displayName.value(), createdAt));
      // Now, not at commit, so that a taken email is reported here.
      entities.flush();
      return true;
    } catch (ConstraintViolationException e) {
      if ("users_email_key".equals(e.getConstraintName())) {
        return false;
      }
      throw e;
    }
  }
}
