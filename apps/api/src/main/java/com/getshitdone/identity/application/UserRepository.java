package com.getshitdone.identity.application;

import com.getshitdone.identity.domain.Account;
import com.getshitdone.identity.domain.DisplayName;
import com.getshitdone.identity.domain.EmailAddress;
import com.getshitdone.shared.OwnerId;
import java.time.Instant;
import java.util.Optional;

public interface UserRepository {

  boolean existsByEmail(EmailAddress email);

  Optional<Account> findByEmail(EmailAddress email);

  Optional<Account> findById(OwnerId id);

  /**
   * Adds an account and writes it to the database at once. Returns false if the email is already
   * taken, after which the transaction can only be rolled back.
   */
  boolean insert(
      OwnerId id,
      EmailAddress email,
      String passwordHash,
      DisplayName displayName,
      Instant createdAt);
}
