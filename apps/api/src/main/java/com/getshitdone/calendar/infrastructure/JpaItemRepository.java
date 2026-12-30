package com.getshitdone.calendar.infrastructure;

import com.getshitdone.calendar.application.ItemRepository;
import com.getshitdone.calendar.domain.CalendarItem;
import com.getshitdone.shared.OwnerId;
import jakarta.persistence.EntityManager;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Stream;
import org.hibernate.exception.ConstraintViolationException;
import org.hibernate.jpa.HibernateHints;
import org.springframework.stereotype.Component;

@Component
class JpaItemRepository implements ItemRepository {

  private static final String CATEGORY_KEY = "calendar_items_category_fkey";
  private static final int MARGIN_DAYS = 2;
  private static final int FETCH_SIZE = 500;

  private final EntityManager entities;

  JpaItemRepository(EntityManager entities) {
    this.entities = entities;
  }

  @Override
  public Optional<CalendarItem> insert(OwnerId owner, CalendarItem item, Instant createdAt) {
    var entity = new ItemEntity(owner.value(), item, createdAt);
    try {
      entities.persist(entity);
      // Now, not at commit, so that a category that has gone is reported here.
      entities.flush();
      return Optional.of(entity.toItem());
    } catch (ConstraintViolationException e) {
      if (CATEGORY_KEY.equals(e.getConstraintName())) {
        return Optional.empty();
      }
      throw e;
    }
  }

  @Override
  public Optional<CalendarItem> find(OwnerId owner, UUID id) {
    return entities
        .createQuery(
            "select i from ItemEntity i where i.ownerId = :owner and i.id = :id", ItemEntity.class)
        .setParameter("owner", owner.value())
        .setParameter("id", id)
        .getResultList()
        .stream()
        .findFirst()
        .map(ItemEntity::toItem);
  }

  @Override
  @SuppressWarnings("unchecked")
  public Optional<CalendarItem> lock(OwnerId owner, UUID id) {
    // Native, because a deletion needs "for update".
    List<ItemEntity> rows =
        entities
            .createNativeQuery(
                "select * from calendar_items where owner_id = :owner and id = :id for update",
                ItemEntity.class)
            .setParameter("owner", owner.value())
            .setParameter("id", id)
            .getResultList();
    return rows.stream().findFirst().map(ItemEntity::toItem);
  }

  @Override
  @SuppressWarnings("unchecked")
  public Map<UUID, Long> lockInCategory(OwnerId owner, UUID categoryId) {
    List<Object[]> rows =
        entities
            .createNativeQuery(
                "select id, version from calendar_items"
                    + " where owner_id = :owner and category_id = :category order by id for update")
            .setParameter("owner", owner.value())
            .setParameter("category", categoryId)
            .getResultList();
    var versions = new LinkedHashMap<UUID, Long>();
    rows.forEach(row -> versions.put((UUID) row[0], ((Number) row[1]).longValue()));
    return versions;
  }

  @Override
  public CalendarItem update(OwnerId owner, CalendarItem item) {
    var entity = locked(owner, item.id());
    entity.set(item);
    entities.flush();
    return entity.toItem();
  }

  @Override
  public void delete(OwnerId owner, UUID id) {
    entities.remove(locked(owner, id));
    entities.flush();
  }

  /** The row that {@link #lock} read, which Hibernate still holds. */
  private ItemEntity locked(OwnerId owner, UUID id) {
    var entity = entities.find(ItemEntity.class, id);
    if (entity == null || !entity.belongsTo(owner.value())) {
      throw new IllegalStateException("Only a locked item of the owner can be written");
    }
    return entity;
  }

  @Override
  @SuppressWarnings("unchecked")
  public Stream<CalendarItem> findNear(OwnerId owner, LocalDate from, LocalDate to) {
    // Two days, because zones can be 26 hours apart. The duration, because a long event may have
    // started weeks before. An all-day item needs no margin, and a reminder lasts nothing, so both
    // are well inside it.
    Stream<ItemEntity> rows =
        entities
            .createNativeQuery(
                "select * from calendar_items where owner_id = :owner and start_local < :before"
                    + " and start_local + make_interval(mins => duration_minutes) > :after",
                ItemEntity.class)
            .setParameter("owner", owner.value())
            .setParameter("before", to.plusDays(MARGIN_DAYS))
            .setParameter("after", from.minusDays(MARGIN_DAYS))
            // Makes PostgreSQL hand them over in steps. Without it, all arrive at once.
            .setHint(HibernateHints.HINT_FETCH_SIZE, FETCH_SIZE)
            .getResultStream();
    return rows.map(row -> {
      // Not kept, so that memory does not grow with the rows that are read and dropped.
      entities.detach(row);
      return row.toItem();
    });
  }

  @Override
  public void detachCategory(OwnerId owner, UUID categoryId) {
    entities
        .createQuery(
            "update ItemEntity i set i.categoryId = null, i.version = i.version + 1"
                + " where i.ownerId = :owner and i.categoryId = :category")
        .setParameter("owner", owner.value())
        .setParameter("category", categoryId)
        .executeUpdate();
  }
}
