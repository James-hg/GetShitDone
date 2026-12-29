package com.getshitdone.identity.infrastructure;

import com.getshitdone.identity.application.SignInAttempts;
import com.getshitdone.identity.domain.EmailAddress;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Counts in memory, because there is one API instance. A restart forgets the counts. An address is
 * refused while it has 10 failures from the last 15 minutes.
 */
@Component
class InMemorySignInAttempts implements SignInAttempts {

  private static final int LIMIT = 10;
  private static final Duration PERIOD = Duration.ofMinutes(15);

  /** Anyone can type any address, so the number remembered must have an end. */
  private static final int MAX_ADDRESSES = 10_000;

  private final Clock clock;

  /** The times of each address's counted attempts, oldest first. */
  private final Map<EmailAddress, Deque<Instant>> attempts;

  @Autowired
  InMemorySignInAttempts(Clock clock) {
    this(clock, MAX_ADDRESSES);
  }

  InMemorySignInAttempts(Clock clock, int maxAddresses) {
    this.clock = clock;
    // In order of last use: when full, the address left alone the longest is forgotten.
    this.attempts =
        new LinkedHashMap<>(16, 0.75f, true) {
          @Override
          protected boolean removeEldestEntry(Map.Entry<EmailAddress, Deque<Instant>> eldest) {
            return size() > maxAddresses;
          }
        };
  }

  @Override
  public synchronized Optional<Duration> tryAttempt(EmailAddress email) {
    var now = clock.instant();
    var times = attempts.computeIfAbsent(email, unused -> new ArrayDeque<>(LIMIT));
    while (!times.isEmpty() && !times.peekFirst().plus(PERIOD).isAfter(now)) {
      times.removeFirst();
    }
    if (times.size() >= LIMIT) {
      return Optional.of(Duration.between(now, times.peekFirst().plus(PERIOD)));
    }
    times.addLast(now);
    return Optional.empty();
  }

  @Override
  public synchronized void succeeded(EmailAddress email) {
    attempts.remove(email);
  }
}
