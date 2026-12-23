package archfixtures.getshitdone.calendar.web;

import archfixtures.getshitdone.calendar.infrastructure.ItemEntity;
import jakarta.persistence.EntityManager;

/** Bad controllers for rule 2, one mistake each. */
public final class BadControllers {

  public static class UsesEntityManager {
    EntityManager entities;
  }

  public static class UsesEntity {
    ItemEntity item;
  }
}
