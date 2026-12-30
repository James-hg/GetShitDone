package com.getshitdone.calendar;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class DateWindowTest {

  @ParameterizedTest
  @CsvSource({"2027-01-04, 24", "2027-03-14, 23", "2027-11-07, 25"})
  void aDayLastsAsLongAsItDoesInItsZone(LocalDate day, int hours) {
    var window = DateWindow.of(day, day.plusDays(1), ZoneId.of("America/Toronto"));

    assertThat(Duration.between(window.start(), window.end())).isEqualTo(Duration.ofHours(hours));
  }

  /** Chile's clocks go forward at midnight, so that day begins at 01:00. */
  @Test
  void aDayThatHasNoMidnightStartsAtItsFirstMoment() {
    var window =
        DateWindow.of(
            LocalDate.parse("2027-09-05"),
            LocalDate.parse("2027-09-06"),
            ZoneId.of("America/Santiago"));

    assertThat(window.start()).isEqualTo(Instant.parse("2027-09-05T04:00:00Z"));
    assertThat(window.end()).isEqualTo(Instant.parse("2027-09-06T03:00:00Z"));
  }

  /** The feed asks for far more than a screen does. */
  @Test
  void maySpanMoreThanAScreenShows() {
    var from = LocalDate.parse("2027-01-01");

    assertThat(DateWindow.of(from, from.plusDays(455), ZoneId.of("UTC")).end())
        .isEqualTo(Instant.parse("2028-03-31T00:00:00Z"));
  }

  @ParameterizedTest
  @CsvSource({"2027-01-04, 2027-01-04", "2027-01-05, 2027-01-04"})
  void holdsAtLeastOneDay(LocalDate from, LocalDate to) {
    assertThatThrownBy(() -> DateWindow.of(from, to, ZoneId.of("UTC")))
        .isInstanceOf(IllegalArgumentException.class);
  }
}
