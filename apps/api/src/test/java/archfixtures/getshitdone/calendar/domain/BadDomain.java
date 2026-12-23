package archfixtures.getshitdone.calendar.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import java.util.function.Supplier;
import org.springframework.data.domain.Sort;

/** Bad domain classes, one mistake each. */
public final class BadDomain {

  /** Rule 1. This package has "domain" in its name but is not ours. */
  public static class UsesSpringData {
    Sort order;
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
}
