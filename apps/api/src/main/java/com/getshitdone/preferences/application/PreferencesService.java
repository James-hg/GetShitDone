package com.getshitdone.preferences.application;

import com.getshitdone.preferences.domain.AccountZone;
import com.getshitdone.shared.OwnerId;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Reads and changes the settings of the person who is logged in. */
@Service
public class PreferencesService {

  private final PreferencesRepository preferences;

  PreferencesService(PreferencesRepository preferences) {
    this.preferences = preferences;
  }

  /** Returns the saved zone name. */
  @Transactional
  public String get(OwnerId owner) {
    // Registration saves the settings with the account, so their absence is a fault of ours.
    return preferences
        .findZone(owner)
        .orElseThrow(() -> new IllegalStateException("No settings for " + owner.value()));
  }

  /**
   * Saves the zone and returns what is now saved. A null zone leaves it as it is.
   *
   * @throws com.getshitdone.shared.Failure {@code INVALID_FIELDS} on {@code timezone}
   */
  @Transactional
  public String changeZone(OwnerId owner, String timezone) {
    if (timezone == null) {
      return get(owner);
    }
    var zone = AccountZone.of(timezone);
    if (!preferences.updateZone(owner, zone)) {
      throw new IllegalStateException("No settings for " + owner.value());
    }
    return zone.value();
  }
}
