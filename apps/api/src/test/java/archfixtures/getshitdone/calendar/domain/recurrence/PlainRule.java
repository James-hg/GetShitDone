package archfixtures.getshitdone.calendar.domain.recurrence;

import archfixtures.getshitdone.shared.OwnerId;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;

/** Allowed in domain.recurrence: dates, collections and {@code shared}. */
public record PlainRule(OwnerId owner, LocalDate first, Set<DayOfWeek> weekdays, int interval) {

  public List<LocalDate> dates() {
    return List.of(first);
  }
}
