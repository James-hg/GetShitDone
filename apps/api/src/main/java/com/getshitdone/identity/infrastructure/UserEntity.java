package com.getshitdone.identity.infrastructure;

import com.getshitdone.identity.domain.Account;
import com.getshitdone.shared.OwnerId;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "users")
class UserEntity {

  @Id private UUID id;
  private String email;
  private String passwordHash;
  private String displayName;
  private Instant createdAt;

  /** For JPA. */
  protected UserEntity() {}

  UserEntity(UUID id, String email, String passwordHash, String displayName, Instant createdAt) {
    this.id = id;
    this.email = email;
    this.passwordHash = passwordHash;
    this.displayName = displayName;
    this.createdAt = createdAt;
  }

  Account toAccount() {
    return new Account(new OwnerId(id), email, passwordHash, displayName);
  }
}
