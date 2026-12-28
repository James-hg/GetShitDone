package com.getshitdone.identity.application;

import com.getshitdone.identity.domain.EmailAddress;
import java.time.Instant;

public interface InvitationRepository {

  /** Stores the invitation for this address, replacing any earlier one. */
  void replace(EmailAddress email, byte[] tokenDigest, Instant expiresAt, Instant createdAt);

  /**
   * Uses up the invitation if the address and digest match and it is unused and unexpired. It does
   * so in one statement, so that of two simultaneous requests only one gets true.
   */
  boolean claim(EmailAddress email, byte[] tokenDigest, Instant now);
}
