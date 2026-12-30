package com.getshitdone.calendar.application;

import com.getshitdone.calendar.DateWindow;
import com.getshitdone.calendar.Occurrence;
import com.getshitdone.calendar.OccurrenceQuery;
import com.getshitdone.calendar.domain.CalendarItem;
import com.getshitdone.calendar.domain.SourceTime;
import com.getshitdone.calendar.domain.Timing;
import com.getshitdone.shared.Failure;
import com.getshitdone.shared.OwnerId;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.Comparator;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class OccurrenceService implements OccurrenceQuery {

  /** Events appear once until items can repeat. */
  private static final String ONCE = "once";

  private final ItemRepository items;

  OccurrenceService(ItemRepository items) {
    this.items = items;
  }

  @Override
  @Transactional(readOnly = true)
  public List<Occurrence> find(OwnerId owner, DateWindow window, int maxResults) {
    try (var near = items.findNear(owner, window.from(), window.to())) {
      // Reading stops at the first one too many.
      var found =
          near.filter(item -> isIn(item.timing(), window))
              .limit(maxResults + 1L)
              .map(item -> occurrence(item, window.zone()))
              .toList();
      if (found.size() > maxResults) {
        throw new Failure(Failure.Kind.INVALID, "TOO_MANY_RESULTS");
      }
      return found.stream().sorted(order(window.zone())).toList();
    }
  }

  /** Times are compared as instants. Whole days are compared as dates, never as instants. */
  private static boolean isIn(Timing timing, DateWindow window) {
    return switch (timing) {
      case Timing.Timed timed -> timed.range().overlaps(window.start(), window.end());
      // One exactly at the start is in, and one exactly at the end is not.
      case Timing.Point(var at) ->
          !at.instant().isBefore(window.start()) && at.instant().isBefore(window.end());
      case Timing.AllDay(var start, var end) ->
          start.isBefore(window.to()) && end.isAfter(window.from());
    };
  }

  /**
   * By start, then end, then title. Instants, not clock readings. An all-day item starts as its
   * first day does in the zone asked for, and comes before what has a time then. Titles ignore
   * case. The id makes the order complete.
   */
  private static Comparator<Occurrence> order(ZoneId asked) {
    return Comparator.comparing((Occurrence o) -> startOf(o, asked))
        .thenComparing(o -> !o.allDay())
        .thenComparing(o -> endOf(o, asked))
        .thenComparing(Occurrence::title, String.CASE_INSENSITIVE_ORDER)
        .thenComparing(Occurrence::title)
        .thenComparing(Occurrence::itemId);
  }

  private static Instant startOf(Occurrence o, ZoneId asked) {
    return o.allDay() ? o.startDate().atStartOfDay(asked).toInstant() : o.startAt().toInstant();
  }

  /** A reminder at a time ends as it starts. */
  private static Instant endOf(Occurrence o, ZoneId asked) {
    if (o.allDay()) {
      return o.endDate().atStartOfDay(asked).toInstant();
    }
    return o.endAt() == null ? o.startAt().toInstant() : o.endAt().toInstant();
  }

  private static Occurrence occurrence(CalendarItem item, ZoneId asked) {
    return switch (item.timing()) {
      case Timing.Timed timed -> {
        var range = timed.range();
        yield occurrence(
            item,
            null,
            range.start().atZone(asked),
            range.end().atZone(asked),
            timed.start(),
            timed.endLocal());
      }
      case Timing.Point(var at) ->
          occurrence(item, null, at.instant().atZone(asked), null, at, null);
      case Timing.AllDay days -> occurrence(item, days, null, null, null, null);
    };
  }

  private static Occurrence occurrence(
      CalendarItem item,
      Timing.AllDay days,
      ZonedDateTime startAt,
      ZonedDateTime endAt,
      SourceTime start,
      LocalDateTime endLocal) {
    return new Occurrence(
        item.id(),
        ONCE,
        item.type().name(),
        item.title(),
        item.categoryId(),
        days != null,
        days == null ? null : days.start(),
        days == null ? null : days.end(),
        startAt,
        endAt,
        start == null ? null : start.zone(),
        // As stored. The end follows from the length.
        start == null ? null : start.local(),
        endLocal,
        item.location(),
        item.version());
  }
}
