package com.getshitdone.preferences;

import com.getshitdone.shared.OwnerId;

/** How other modules set up the settings of a new account. */
public interface PreferencesSetup {

  /**
   * Saves the settings a new account starts with. Must run inside the caller's transaction.
   *
   * @throws com.getshitdone.shared.Failure {@code INVALID_FIELDS} on {@code timezone}
   */
  void createDefaults(OwnerId owner, String timezone);
}
