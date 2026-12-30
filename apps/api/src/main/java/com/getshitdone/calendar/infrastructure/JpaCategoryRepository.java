package com.getshitdone.calendar.infrastructure;

import com.getshitdone.calendar.application.CategoryRepository;
import com.getshitdone.calendar.domain.Category;
import com.getshitdone.shared.OwnerId;
import jakarta.persistence.EntityManager;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.stereotype.Component;

@Component
class JpaCategoryRepository implements CategoryRepository {

  private static final String NAME_INDEX = "categories_owner_name_key";

  private final EntityManager entities;

  JpaCategoryRepository(EntityManager entities) {
    this.entities = entities;
  }

  @Override
  public List<Category> list(OwnerId owner) {
    return entities
        .createQuery(
            "select c from CategoryEntity c where c.ownerId = :owner order by lower(c.name)",
            CategoryEntity.class)
        .setParameter("owner", owner.value())
        .getResultList()
        .stream()
        .map(CategoryEntity::toCategory)
        .toList();
  }

  @Override
  public Optional<Category> find(OwnerId owner, UUID id) {
    return entities
        .createQuery(
            "select c from CategoryEntity c where c.ownerId = :owner and c.id = :id",
            CategoryEntity.class)
        .setParameter("owner", owner.value())
        .setParameter("id", id)
        .getResultList()
        .stream()
        .findFirst()
        .map(CategoryEntity::toCategory);
  }

  @Override
  public boolean insert(OwnerId owner, Category category, Instant createdAt) {
    try {
      entities.persist(new CategoryEntity(owner.value(), category, createdAt));
      // Now, not at commit, so that a taken name is reported here.
      entities.flush();
      return true;
    } catch (ConstraintViolationException e) {
      if (isTakenName(e)) {
        return false;
      }
      throw e;
    }
  }

  @Override
  public Update update(OwnerId owner, Category category) {
    try {
      var changed =
          entities
              .createQuery(
                  "update CategoryEntity c set c.name = :name, c.color = :color,"
                      + " c.countsTowardWorkload = :counts"
                      + " where c.ownerId = :owner and c.id = :id")
              .setParameter("name", category.name())
              .setParameter("color", category.color())
              .setParameter("counts", category.countsTowardWorkload())
              .setParameter("owner", owner.value())
              .setParameter("id", category.id())
              .executeUpdate();
      return changed > 0 ? Update.SAVED : Update.NOT_FOUND;
    } catch (ConstraintViolationException e) {
      if (isTakenName(e)) {
        return Update.NAME_TAKEN;
      }
      throw e;
    }
  }

  @Override
  public boolean lock(OwnerId owner, UUID id) {
    // Native, for "for update". Hibernate's write lock is "for no key update", which lets an item
    // referring to the category be inserted.
    return !entities
        .createNativeQuery(
            "select 1 from categories where owner_id = :owner and id = :id for update")
        .setParameter("owner", owner.value())
        .setParameter("id", id)
        .getResultList()
        .isEmpty();
  }

  @Override
  public Optional<Category> hold(OwnerId owner, UUID id) {
    var held =
        entities
            .createNativeQuery(
                "select 1 from categories where owner_id = :owner and id = :id for key share")
            .setParameter("owner", owner.value())
            .setParameter("id", id)
            .getResultList();
    // Read afterwards, so that what is returned is what is held.
    return held.isEmpty() ? Optional.empty() : find(owner, id);
  }

  @Override
  public boolean delete(OwnerId owner, UUID id) {
    return entities
            .createQuery("delete from CategoryEntity c where c.ownerId = :owner and c.id = :id")
            .setParameter("owner", owner.value())
            .setParameter("id", id)
            .executeUpdate()
        > 0;
  }

  private static boolean isTakenName(ConstraintViolationException e) {
    return NAME_INDEX.equals(e.getConstraintName());
  }
}
