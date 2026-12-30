package com.getshitdone.calendar.infrastructure;

import com.getshitdone.calendar.application.RetryRecords;
import com.getshitdone.calendar.domain.IdempotencyKey;
import com.getshitdone.shared.OwnerId;
import jakarta.persistence.EntityManager;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Plain SQL, because "on conflict do nothing" has no form in JPA. */
@Component
class JpaRetryRecords implements RetryRecords {

  private final EntityManager entities;

  JpaRetryRecords(EntityManager entities) {
    this.entities = entities;
  }

  @Override
  public Claim claim(OwnerId owner, IdempotencyKey key, byte[] digest, Instant now) {
    // Again only if the record that was in the way was forgotten before it could be read.
    while (true) {
      // The database decides. Reading first would let two requests at once both find nothing.
      var added =
          entities
              .createNativeQuery(
                  "insert into item_requests (owner_id, key, digest, created_at)"
                      + " values (:owner, :key, :digest, :now) on conflict do nothing")
              .setParameter("owner", owner.value())
              .setParameter("key", key.value())
              .setParameter("digest", digest)
              .setParameter("now", now)
              .executeUpdate();
      if (added == 1) {
        return new Claim.New();
      }
      List<?> found =
          entities
              .createNativeQuery(
                  "select digest, item_id from item_requests where owner_id = :owner and key = :key")
              .setParameter("owner", owner.value())
              .setParameter("key", key.value())
              .getResultList();
      if (!found.isEmpty()) {
        var row = (Object[]) found.getFirst();
        return MessageDigest.isEqual(digest, (byte[]) row[0])
            ? new Claim.Replay((UUID) row[1])
            : new Claim.Different();
      }
    }
  }

  @Override
  public void complete(OwnerId owner, IdempotencyKey key, UUID itemId) {
    entities
        .createNativeQuery(
            "update item_requests set item_id = :item where owner_id = :owner and key = :key")
        .setParameter("item", itemId)
        .setParameter("owner", owner.value())
        .setParameter("key", key.value())
        .executeUpdate();
  }

  @Override
  public void forget(OwnerId owner, Instant cutoff) {
    entities
        .createNativeQuery(
            "delete from item_requests where owner_id = :owner and created_at < :cutoff")
        .setParameter("owner", owner.value())
        .setParameter("cutoff", cutoff)
        .executeUpdate();
  }
}
