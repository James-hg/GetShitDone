package com.getshitdone.identity;

/** How other modules create an account. */
public interface AccountCreation {

  /**
   * Creates the account an invitation was issued for, and uses that invitation up. Must run inside
   * the caller's transaction, so that a later failure undoes both.
   *
   * @throws com.getshitdone.shared.Failure {@code INVALID_FIELDS} or {@code INVITATION_INVALID}
   */
  AccountSummary createInvited(NewAccount account);
}
