package com.getshitdone.calendar.application;

import com.getshitdone.calendar.DateWindow;
import com.getshitdone.calendar.Occurrence;
import com.getshitdone.calendar.OccurrenceQuery;
import com.getshitdone.calendar.domain.CalendarItem;
import com.getshitdone.shared.Failure;
import com.getshitdone.shared.OwnerId;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class OccurrenceService implements OccurrenceQuery {

  /** By instant, not by clock reading. Titles ignore case. The id makes the order complete. */
  private static final Comparator<Occurrence> ORDER =
      Comparator.comparing((Occurrence o) -> o.startAt().toInstant())
          .thenComparing(o -> o.endAt().toInstant())
          .thenComparing(Occurrence::title, String.CASE_INSENSITIVE_ORDER)
          .thenComparing(Occurrence::title)
          .thenComparing(Occurrence::itemId);

  /** Events appear once until items can repeat. */
  private static final String ONCE = "once";

  private final ItemRepository items;

  OccurrenceService(ItemRepository items) {
    this.items = items;
  }

  @Override
  @Transactional(readOnly = true)
  public List<Occurrence> find(OwnerId owner, DateWindow window, int maxResults) {
    var start = window.start();
    var end = window.end();
    try (var near = items.findNear(owner, window.from(), window.to())) {
      // Reading stops at the first one too many.
      var found =
          near.filter(item -> item.range().overlaps(start, end))
              .limit(maxResults + 1L)
              .map(item -> occurrence(item, window.zone()))
              .toList();
      if (found.size() > maxResults) {
        throw new Failure(Failure.Kind.INVALID, "TOO_MANY_RESULTS");
      }
      return found.stream().sorted(ORDER).toList();
    }
  }

  private static Occurrence occurrence(CalendarItem item, ZoneId asked) {
    var range = item.range();
    var own = item.start().zone();
    return new Occurrence(
        item.id(),
        ONCE,
        item.type().name(),
        item.title(),
        item.categoryId(),
        range.start().atZone(asked),
        range.end().atZone(asked),
        own,
        // As stored. The end follows from the duration.
        item.start().local(),
        local(range.end(), own));
  }

  private static LocalDateTime local(Instant instant, ZoneId zone) {
    return LocalDateTime.ofInstant(instant, zone);
  }
}
