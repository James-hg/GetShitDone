package archfixtures.getshitdone.calendar;

import archfixtures.getshitdone.calendar.domain.PlainItem;
import jakarta.persistence.EntityManager;
import org.springframework.stereotype.Component;

/** Bad public interfaces for rule 9, one mistake each. */
public final class BadRoots {

  public static class UsesItsOwnSubPackage {
    PlainItem item;
  }

  @Component
  public static class UsesSpring {}

  public static class UsesJpa {
    EntityManager entities;
  }
}
