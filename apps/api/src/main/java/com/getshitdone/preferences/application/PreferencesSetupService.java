package com.getshitdone.preferences.application;

import com.getshitdone.preferences.PreferencesSetup;
import com.getshitdone.preferences.domain.AccountZone;
import com.getshitdone.shared.OwnerId;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
class PreferencesSetupService implements PreferencesSetup {

  private final PreferencesRepository preferences;

  PreferencesSetupService(PreferencesRepository preferences) {
    this.preferences = preferences;
  }

  @Override
  @Transactional(propagation = Propagation.MANDATORY)
  public void createDefaults(OwnerId owner, String timezone) {
    preferences.insert(owner, AccountZone.of(timezone));
  }
}
