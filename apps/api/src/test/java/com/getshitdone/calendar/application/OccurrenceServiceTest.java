package com.getshitdone.calendar.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.getshitdone.calendar.DateWindow;
import com.getshitdone.calendar.domain.CalendarItem;
import com.getshitdone.calendar.domain.When;
import com.getshitdone.shared.Failure;
import com.getshitdone.shared.OwnerId;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

/** How the query treats what the database gives it, which may include what does not belong. */
class OccurrenceServiceTest {

  private static final OwnerId OWNER = new OwnerId(UUID.randomUUID());
  private static final DateWindow WEEK =
      DateWindow.of(LocalDate.parse("2027-01-04"), LocalDate.parse("2027-01-11"), ZoneId.of("UTC"));

  private final AtomicInteger read = new AtomicInteger();
  private final AtomicBoolean closed = new AtomicBoolean();

  /** Every other row is outside the week. There are far more than it takes to be refused. */
  @Test
  void stopsReadingAtTheFirstResultTooMany() {
    var query = over(Stream.generate(this::nextRow).limit(1000));

    assertThatThrownBy(() -> query.find(OWNER, WEEK, 10))
        .isInstanceOfSatisfying(
            Failure.class, failure -> assertThat(failure.code()).isEqualTo("TOO_MANY_RESULTS"));
    // The eleventh that counts is the twenty-second read.
    assertThat(read).hasValue(22);
    assertThat(closed).isTrue();
  }

  @Test
  void rowsOutsideTheWindowDoNotCountTowardTheLimit() {
    var query = over(Stream.generate(this::nextRow).limit(21));

    assertThat(query.find(OWNER, WEEK, 10)).hasSize(10);
    assertThat(closed).isTrue();
  }

  /** The feed may ask with no limit of its own. */
  @Test
  void theLargestLimitDoesNotOverflow() {
    var query = over(Stream.generate(this::nextRow).limit(4));

    assertThat(query.find(OWNER, WEEK, Integer.MAX_VALUE)).hasSize(2);
  }

  /** An odd row is before the week, an even one inside it. */
  private CalendarItem nextRow() {
    var number = read.incrementAndGet();
    var start = LocalDateTime.parse(number % 2 == 0 ? "2027-01-05T09:00" : "2027-01-02T09:00");
    return CalendarItem.create(
        UUID.randomUUID(),
        "EVENT",
        "a",
        new When(false, null, null, "UTC", start, start.plusHours(1)),
        null,
        null,
        null,
        null,
        null);
  }

  private OccurrenceService over(Stream<CalendarItem> rows) {
    return new OccurrenceService(
        new ItemRepository() {
          @Override
          public Optional<CalendarItem> insert(OwnerId owner, CalendarItem item, Instant at) {
            throw new UnsupportedOperationException();
          }

          @Override
          public Optional<CalendarItem> find(OwnerId owner, UUID id) {
            throw new UnsupportedOperationException();
          }

          @Override
          public Optional<CalendarItem> lock(OwnerId owner, UUID id) {
            throw new UnsupportedOperationException();
          }

          @Override
          public Map<UUID, Long> lockInCategory(OwnerId owner, UUID categoryId) {
            throw new UnsupportedOperationException();
          }

          @Override
          public CalendarItem update(OwnerId owner, CalendarItem item) {
            throw new UnsupportedOperationException();
          }

          @Override
          public void delete(OwnerId owner, UUID id) {
            throw new UnsupportedOperationException();
          }

          @Override
          public Stream<CalendarItem> findNear(OwnerId owner, LocalDate from, LocalDate to) {
            return rows.onClose(() -> closed.set(true));
          }

          @Override
          public void detachCategory(OwnerId owner, UUID categoryId) {
            throw new UnsupportedOperationException();
          }
        });
  }
}
