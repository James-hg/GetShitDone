package com.getshitdone.support;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

/** The real time, moved forward by as much as a test asks, so that no test has to wait. */
public final class MutableClock extends Clock {

  private volatile Duration ahead = Duration.ZERO;
  private volatile Instant frozenAt;

  public void advance(Duration by) {
    if (frozenAt != null) {
      frozenAt = frozenAt.plus(by);
    } else {
      ahead = ahead.plus(by);
    }
  }

  /** Stops the clock, for a test that asserts an exact number of seconds. */
  public void freeze() {
    frozenAt = instant();
  }

  public void reset() {
    ahead = Duration.ZERO;
    frozenAt = null;
  }

  @Override
  public Instant instant() {
    var frozen = frozenAt;
    return frozen != null ? frozen : Instant.now().plus(ahead);
  }

  @Override
  public ZoneId getZone() {
    return ZoneOffset.UTC;
  }

  @Override
  public Clock withZone(ZoneId zone) {
    throw new UnsupportedOperationException();
  }
}
