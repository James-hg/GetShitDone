package com.getshitdone.identity.infrastructure;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * The repository writes this table with single statements. The mapping exists so that Hibernate
 * checks at startup that the table matches.
 */
@Entity
@Table(name = "allowed_accounts")
class InvitationEntity {

  @Id private String email;
  private byte[] tokenDigest;
  private Instant expiresAt;
  private Instant usedAt;
  private Instant createdAt;

  /** For JPA. */
  protected InvitationEntity() {}
}
