package archfixtures.getshitdone.calendar.domain;

import java.security.KeyPairGenerator;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Date;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.Supplier;
import org.springframework.data.domain.Sort;

/** Bad domain classes, one mistake each. */
public final class BadDomain {

  /** Rule 1. This package has "domain" in its name but is not ours. */
  public static class UsesSpringData {
    Sort order;
  }

  /** Rule 1. In the same package as SecureRandom, which is allowed by name. */
  public static class UsesAnotherSecurityClass {
    KeyPairGenerator keys;
  }

  /** Rule 6. */
  public static class ReadsClock {
    Instant created = Instant.now();
  }

  /** Rule 6, as a method reference. There is no call to see in the bytecode. */
  public static class ReadsClockByReference {
    Supplier<LocalDate> today = LocalDate::now;
  }

  /** Rule 6. */
  public static class MakesItsOwnId {
    UUID id = UUID.randomUUID();
  }

  /** Rule 6. */
  public static class MakesADateOfNow {
    Date created = new Date();
  }

  /** Rule 6. */
  public static class MakesADateOfNowByReference {
    Supplier<Date> now = Date::new;
  }

  /** Rule 6. */
  public static class ReadsMillis {
    long created = System.currentTimeMillis();
  }

  /** Rule 6. */
  public static class TakesTheUtcClock {
    Clock clock = Clock.systemUTC();
  }

  /** Rule 6. */
  public static class TakesTheZonedClock {
    Clock clock = Clock.systemDefaultZone();
  }

  /** Rule 6. */
  public static class TakesAZoneClockByReference {
    Function<ZoneId, Clock> clocks = Clock::system;
  }

  /** Rule 6. */
  public static class MakesItsOwnRandom {
    SecureRandom random = new SecureRandom();
  }

  /** Rule 6. */
  public static class MakesItsOwnRandomByReference {
    Supplier<SecureRandom> random = SecureRandom::new;
  }

  /** Rule 6. */
  public static class AsksForARandom {
    SecureRandom random() throws NoSuchAlgorithmException {
      return SecureRandom.getInstance("SHA1PRNG");
    }
  }

  /** Rule 6. */
  public static class AsksForAStrongRandom {
    SecureRandom random() throws NoSuchAlgorithmException {
      return SecureRandom.getInstanceStrong();
    }
  }
}
