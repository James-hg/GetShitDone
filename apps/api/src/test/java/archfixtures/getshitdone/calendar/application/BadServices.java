package archfixtures.getshitdone.calendar.application;

import archfixtures.getshitdone.calendar.infrastructure.ItemEntity;
import archfixtures.getshitdone.calendar.web.ItemController;
import jakarta.persistence.EntityManager;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

/** Bad use cases for rule 3, one mistake each. */
public final class BadServices {

  public static class UsesEntityManager {
    EntityManager entities;
  }

  public static class UsesJpaRepository {
    JpaRepository<Object, UUID> items;
  }

  public static class UsesEntity {
    ItemEntity item;
  }

  public static class UsesController {
    ItemController controller;
  }
}
