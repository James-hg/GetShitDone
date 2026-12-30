package archfixtures.getshitdone.calendar.application;

import archfixtures.getshitdone.shared.OwnerId;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

/** Bad repositories for rule 7, one mistake each. */
public final class BadRepositories {

  public interface FindsByIdAloneRepository {
    Object find(UUID id);
  }

  public interface TakesTheOwnerSecondRepository {
    Object find(UUID id, OwnerId owner);
  }

  public interface ListsEveryonesRepository {
    Object list();
  }

  /** Declares nothing itself, but inherits {@code findById}. */
  public interface InheritsSpringDataRepository extends JpaRepository<Object, UUID> {}
}
