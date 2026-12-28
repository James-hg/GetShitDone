package com.getshitdone.identity.application;

import com.getshitdone.identity.domain.EmailAddress;
import com.getshitdone.identity.domain.InvitationToken;
import com.getshitdone.shared.Failure;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Issues invitations. Only the operator's command calls it: no web endpoint does. */
@Service
public class InvitationService {

  private static final Duration LIFETIME = Duration.ofDays(7);

  private final InvitationRepository invitations;
  private final UserRepository users;
  private final SecureRandom random;
  private final Clock clock;

  InvitationService(
      InvitationRepository invitations, UserRepository users, SecureRandom random, Clock clock) {
    this.invitations = invitations;
    this.users = users;
    this.random = random;
    this.clock = clock;
  }

  /**
   * Returns a new token for this address, and stops any earlier one from working.
   *
   * @throws Failure {@code ACCOUNT_EXISTS} if the address already has an account
   */
  @Transactional
  public InvitationToken invite(EmailAddress email) {
    if (users.existsByEmail(email)) {
      throw new Failure(Failure.Kind.INVALID, "ACCOUNT_EXISTS");
    }
    var token = InvitationToken.generate(random);
    var now = clock.instant();
    invitations.replace(email, token.digest(), now.plus(LIFETIME), now);
    return token;
  }
}
