package com.getshitdone.onboarding.application;

import com.getshitdone.shared.OwnerId;

public interface OnboardingProgressRepository {

  /** Records that this new account has not finished its first-run setup. */
  void insert(OwnerId owner);
}
