package com.getshitdone.identity.application;

import com.getshitdone.identity.domain.EmailAddress;
import java.time.Duration;
import java.util.Optional;

/** Stops guessing: each address gets a limited number of failed logins in a period. */
public interface SignInAttempts {

  /**
   * Counts an attempt for this address, as a failure until {@link #succeeded} says otherwise. If
   * the address has had too many, it counts nothing and returns how long to wait. Checking and
   * counting are one step, so that simultaneous attempts cannot all pass the check.
   */
  Optional<Duration> tryAttempt(EmailAddress email);

  /** Forgets the attempts for this address. */
  void succeeded(EmailAddress email);
}
