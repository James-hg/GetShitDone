package com.getshitdone.calendar.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class CalendarItemTest {

  private static final String START = "2027-01-04T09:00";
  private static final String END = "2027-01-04T11:00";

  @Test
  void keepsTheStartAndTheElapsedTime() {
    var item = titled("Java lecture");

    assertThat(item.timing())
        .isInstanceOfSatisfying(
            Timing.Timed.class,
            timed -> {
              assertThat(timed.start().local()).isEqualTo(LocalDateTime.parse(START));
              assertThat(timed.length()).isEqualTo(Duration.ofHours(2));
            });
    assertThat(item.version()).isZero();
    assertThat(item.categoryId()).isNull();
  }

  @ParameterizedTest
  @ValueSource(strings = {"a", "  a  "})
  void theTitleIsTrimmed(String title) {
    assertThat(titled(title).title()).isEqualTo("a");
  }

  /** Characters are counted as the database counts them, not in Java's two halves. */
  @Test
  void aTitleMayBe255CharactersLong() {
    var faces = "\ud83d\ude00".repeat(255);

    assertThat(titled(faces).title()).isEqualTo(faces);
    assertThat(titled(" " + "a".repeat(255) + " ").title()).hasSize(255);
    assertRefused(() -> titled(faces + "a"), "title", FieldError.Code.TOO_LONG);
  }

  @ParameterizedTest
  @ValueSource(strings = {"a\nb", "a\tb", "a\u0000b", "a\ud800b", "a\u2028b", "a\u2029b"})
  void hiddenCharactersAreRefused(String title) {
    assertRefused(() -> titled(title), "title", FieldError.Code.INVALID_FORMAT);
  }

  @ParameterizedTest
  @CsvSource({"2000-01-01T00:00, 2000-01-01T00:01", "2100-12-31T23:58, 2100-12-31T23:59"})
  void theFirstAndLastYearsAreAllowed(String start, String end) {
    assertThat(((Timing.Timed) between(start, end).timing()).length())
        .isEqualTo(Duration.ofMinutes(1));
  }

  @ParameterizedTest
  @CsvSource({
    "1999-12-31T23:59, 2027-01-01T00:00, startLocal, OUT_OF_RANGE",
    "2027-01-01T00:00, 2101-01-01T00:00, endLocal,   OUT_OF_RANGE",
    "2027-01-04T09:00:01, 2027-01-04T11:00, startLocal, INVALID_FORMAT",
    "2027-01-04T09:00, 2027-01-04T11:00:00.5, endLocal, INVALID_FORMAT"
  })
  void timesAreWholeMinutesFrom2000To2100(
      String start, String end, String field, FieldError.Code code) {
    assertRefused(() -> between(start, end), field, code);
  }

  @Test
  void theTitleIsNotInItsText() {
    assertThat(titled("Private title").toString()).doesNotContain("Private");
  }

  private static CalendarItem titled(String title) {
    return create(title, START, END);
  }

  private static CalendarItem between(String start, String end) {
    return create("a", start, end);
  }

  private static CalendarItem create(String title, String start, String end) {
    return CalendarItem.create(
        UUID.randomUUID(),
        "EVENT",
        title,
        new When(
            false,
            null,
            null,
            "America/Vancouver",
            LocalDateTime.parse(start),
            LocalDateTime.parse(end)),
        null,
        null,
        null,
        null,
        null);
  }

  private static void assertRefused(Runnable create, String field, FieldError.Code code) {
    assertThatThrownBy(create::run)
        .isInstanceOfSatisfying(
            Failure.class,
            failure ->
                assertThat(failure.fieldErrors())
                    .extracting(FieldError::field, FieldError::code)
                    .containsExactly(tuple(field, code)));
  }
}
