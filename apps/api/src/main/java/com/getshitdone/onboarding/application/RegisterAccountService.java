package com.getshitdone.onboarding.application;

import com.getshitdone.identity.AccountCreation;
import com.getshitdone.identity.AccountSummary;
import com.getshitdone.identity.NewAccount;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Registration touches several modules, and this is the one place that reads the steps in order.
 */
@Service
public class RegisterAccountService {

  private final AccountCreation accounts;
  private final OnboardingProgressRepository progress;

  RegisterAccountService(AccountCreation accounts, OnboardingProgressRepository progress) {
    this.accounts = accounts;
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
    progress.insert(account.id());
    return account;
  }
}
