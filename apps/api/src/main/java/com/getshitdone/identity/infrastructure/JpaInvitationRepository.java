package com.getshitdone.identity.infrastructure;

import com.getshitdone.identity.application.InvitationRepository;
import com.getshitdone.identity.domain.EmailAddress;
import jakarta.persistence.EntityManager;
import java.time.Instant;
import org.springframework.stereotype.Component;

@Component
class JpaInvitationRepository implements InvitationRepository {

  private final EntityManager entities;

  JpaInvitationRepository(EntityManager entities) {
    this.entities = entities;
  }

  @Override
  public void replace(
      EmailAddress email, byte[] tokenDigest, Instant expiresAt, Instant createdAt) {
    entities
        .createNativeQuery(
            """
            INSERT INTO allowed_accounts (email, token_digest, expires_at, used_at, created_at)
            VALUES (:email, :digest, :expiresAt, NULL, :createdAt)
            ON CONFLICT (email) DO UPDATE
            SET token_digest = excluded.token_digest,
                expires_at = excluded.expires_at,
                used_at = NULL,
                created_at = excluded.created_at
            """)
        .setParameter("email", email.value())
        .setParameter("digest", tokenDigest)
        .setParameter("expiresAt", expiresAt)
        .setParameter("createdAt", createdAt)
        .executeUpdate();
  }

  @Override
  public boolean claim(EmailAddress email, byte[] tokenDigest, Instant now) {
    var changed =
        entities
            .createNativeQuery(
                """
                UPDATE allowed_accounts SET used_at = :now
                WHERE email = :email AND token_digest = :digest
                  AND used_at IS NULL AND expires_at > :now
                """)
            .setParameter("email", email.value())
            .setParameter("digest", tokenDigest)
            .setParameter("now", now)
            .executeUpdate();
    return changed == 1;
  }
}
