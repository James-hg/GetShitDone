package com.getshitdone.calendar.application;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

/** A token that undoes something, and for how many seconds to offer it. */
public record UndoOffer(UUID token, int seconds) {

  /** The person is offered less than the server allows, so that a late press still arrives. */
  private static final int OFFERED_SECONDS = 30;

  /** For something that has just been done. */
  static UndoOffer fresh(UUID token) {
    return new UndoOffer(token, OFFERED_SECONDS);
  }

  /** What is left of the offer: less than 1 once all of it has passed. */
  static int secondsLeft(Instant madeAt, Instant now) {
    // Never more than was first offered, even if another server's clock is ahead.
    var passed = Math.max(0, Duration.between(madeAt, now).toSeconds());
    return Math.toIntExact(OFFERED_SECONDS - passed);
  }
}
