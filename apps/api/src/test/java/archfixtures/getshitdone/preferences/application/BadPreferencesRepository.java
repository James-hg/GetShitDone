package archfixtures.getshitdone.preferences.application;

import java.util.UUID;

/** Bad (rule 7): the other module the rule covers, taking a bare id. */
public interface BadPreferencesRepository {
  Object find(UUID ownerId);
}
