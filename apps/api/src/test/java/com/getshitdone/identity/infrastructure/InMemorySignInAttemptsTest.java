package com.getshitdone.identity.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;

import com.getshitdone.identity.domain.EmailAddress;
import com.getshitdone.support.MutableClock;
import java.time.Duration;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class InMemorySignInAttemptsTest {

  private static final EmailAddress SAM = EmailAddress.of("sam@example.com");
  private static final EmailAddress KIM = EmailAddress.of("kim@example.com");
  private static final EmailAddress LEE = EmailAddress.of("lee@example.com");

  private final MutableClock clock = new MutableClock();

  @BeforeEach
  void stopTheClock() {
    clock.freeze();
  }

  @Test
  void eachFailureStopsCountingFifteenMinutesAfterItHappened() {
    var attempts = new InMemorySignInAttempts(clock, 10);
    assertThat(attempts.tryAttempt(SAM)).isEmpty();
    clock.advance(Duration.ofMinutes(5));
    for (var i = 0; i < 9; i++) {
      assertThat(attempts.tryAttempt(SAM)).isEmpty();
    }
    assertThat(attempts.tryAttempt(SAM)).contains(Duration.ofMinutes(10));

    clock.advance(Duration.ofMinutes(10));

    // Only the first has aged out, so there is room for one, and then none until the other nine do.
    assertThat(attempts.tryAttempt(SAM)).isEmpty();
    assertThat(attempts.tryAttempt(SAM)).contains(Duration.ofMinutes(5));
  }

  @Test
  void theNumberOfAddressesIsBoundedAndTheOneLeftAloneLongestGoesFirst() {
    var attempts = new InMemorySignInAttempts(clock, 2);
    for (var i = 0; i < 10; i++) {
      attempts.tryAttempt(SAM);
      attempts.tryAttempt(KIM);
    }
    // Sam's was used last, so Kim's is the one to go.
    assertThat(attempts.tryAttempt(SAM)).isPresent();

    attempts.tryAttempt(LEE);

    assertThat(attempts.tryAttempt(SAM)).isPresent();
    assertThat(attempts.tryAttempt(KIM)).isEmpty();
  }
}
