package com.getshitdone.identity.application;

import com.getshitdone.identity.domain.Account;
import com.getshitdone.shared.Failure;
import com.getshitdone.shared.OwnerId;
import org.springframework.stereotype.Service;

/** Reads the account of the person who is logged in. */
@Service
public class CurrentAccountService {

  private final UserRepository users;

  CurrentAccountService(UserRepository users) {
    this.users = users;
  }

  /**
   * @throws Failure {@code UNAUTHENTICATED} if a session outlived its account
   */
  public Account get(OwnerId owner) {
    return users
        .findById(owner)
        .orElseThrow(() -> new Failure(Failure.Kind.UNAUTHENTICATED, "UNAUTHENTICATED"));
  }
}
