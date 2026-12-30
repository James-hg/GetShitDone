package com.getshitdone.onboarding.application;

import com.getshitdone.calendar.CategorySetup;
import com.getshitdone.identity.AccountCreation;
import com.getshitdone.identity.AccountSummary;
import com.getshitdone.identity.NewAccount;
import com.getshitdone.preferences.PreferencesSetup;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Registration touches several modules, and this is the one place that reads the steps in order.
 */
@Service
public class RegisterAccountService {

  private final AccountCreation accounts;
  private final PreferencesSetup preferences;
  private final CategorySetup categories;
  private final OnboardingProgressRepository progress;

  RegisterAccountService(
      AccountCreation accounts,
      PreferencesSetup preferences,
      CategorySetup categories,
      OnboardingProgressRepository progress) {
    this.accounts = accounts;
    this.preferences = preferences;
    this.categories = categories;
    this.progress = progress;
  }

  /** Everything here is committed together, or nothing is and the invitation still works. */
  @Transactional
  public AccountSummary register(RegisterCommand command) {
    var account =
        accounts.createInvited(
            new NewAccount(
                command.email(),
                command.invitationToken(),
                command.password(),
                command.displayName()));
    // The zone is checked here, after identity has reported anything wrong with its own fields.
    preferences.createDefaults(account.id(), command.timezone());
    categories.createDefaults(account.id());
    progress.insert(account.id());
    return account;
  }
}
