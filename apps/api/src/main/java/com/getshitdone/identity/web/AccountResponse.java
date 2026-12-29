package com.getshitdone.identity.web;

import com.getshitdone.identity.domain.Account;
import java.util.UUID;

/** {@code AccountSummary} in the contract. */
record AccountResponse(UUID id, String email, String displayName) {

  static AccountResponse of(Account account) {
    return new AccountResponse(account.id().value(), account.email(), account.displayName());
  }
}
