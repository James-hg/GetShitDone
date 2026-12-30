package com.getshitdone.calendar.application;

import com.getshitdone.calendar.domain.IdempotencyKey;
import com.getshitdone.shared.OwnerId;
import java.time.Instant;
import java.util.UUID;

/**
 * Remembers which keys have saved something. A claim belongs to the caller's transaction: if that
 * rolls back, the key is free again.
 */
public interface RetryRecords {

  sealed interface Claim {
    /** The key is new, and now held until the transaction ends. */
    record New() implements Claim {}

    /** The key has saved these same details before. */
    record Replay(UUID itemId) implements Claim {}

    /** The key has saved other details before. */
    record Different() implements Claim {}
  }

  /** Waits for another transaction that holds the same key to end. */
  Claim claim(OwnerId owner, IdempotencyKey key, byte[] digest, Instant now);

  void complete(OwnerId owner, IdempotencyKey key, UUID itemId);

  /** Forgets this owner's keys made before {@code cutoff}. */
  void forget(OwnerId owner, Instant cutoff);
}
