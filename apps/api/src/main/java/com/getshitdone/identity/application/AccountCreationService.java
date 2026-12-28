package com.getshitdone.identity.application;

import com.getshitdone.identity.AccountCreation;
import com.getshitdone.identity.AccountSummary;
import com.getshitdone.identity.NewAccount;
import com.getshitdone.identity.domain.DisplayName;
import com.getshitdone.identity.domain.EmailAddress;
import com.getshitdone.identity.domain.InvitationToken;
import com.getshitdone.identity.domain.NewPassword;
import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldErrors;
import com.getshitdone.shared.OwnerId;
import java.time.Clock;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
class AccountCreationService implements AccountCreation {

  private final InvitationRepository invitations;
  private final UserRepository users;
  private final PasswordHasher hasher;
  private final Clock clock;

  AccountCreationService(
      InvitationRepository invitations, UserRepository users, PasswordHasher hasher, Clock clock) {
    this.invitations = invitations;
    this.users = users;
    this.hasher = hasher;
    this.clock = clock;
  }

  @Override
  @Transactional(propagation = Propagation.MANDATORY)
  public AccountSummary createInvited(NewAccount account) {
    var errors = new FieldErrors();
    var email = errors.check(() -> EmailAddress.of(account.email()));
    var password = errors.check(() -> NewPassword.of(account.password()));
    var displayName = errors.check(() -> DisplayName.of(account.displayName()));
    var token = errors.check(() -> InvitationToken.of(account.invitationToken()));
    errors.throwIfAny();

    var now = clock.instant();
    // Claim before hashing: a made-up token must not be able to make the server do slow work.
    if (!invitations.claim(email, token.digest(), now)) {
      throw invitationInvalid();
    }
    var id = new OwnerId(UUID.randomUUID());
    if (!users.insert(id, email, hasher.hash(password), displayName, now)) {
      throw invitationInvalid();
    }
    return new AccountSummary(id, email.value(), displayName.value());
  }

  /** One error for every invitation problem, so nobody learns who is invited or registered. */
  private static Failure invitationInvalid() {
    return new Failure(Failure.Kind.INVALID, "INVITATION_INVALID");
  }
}
