package com.getshitdone.preferences.application;

import com.getshitdone.preferences.domain.AccountZone;
import com.getshitdone.shared.OwnerId;
import java.util.Optional;

public interface PreferencesRepository {

  void insert(OwnerId owner, AccountZone zone);

  Optional<String> findZone(OwnerId owner);

  /** Returns false if the account has no settings. */
  boolean updateZone(OwnerId owner, AccountZone zone);
}
