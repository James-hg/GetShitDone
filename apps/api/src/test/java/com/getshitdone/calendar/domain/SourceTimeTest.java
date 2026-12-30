package com.getshitdone.calendar.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

/** ADR 0002. Toronto, because Vancouver's clocks no longer change. */
class SourceTimeTest {

  private static final ZoneId TORONTO = ZoneId.of("America/Toronto");
  private static final ZoneOffset SUMMER = ZoneOffset.ofHours(-4);
  private static final ZoneOffset WINTER = ZoneOffset.ofHours(-5);

  @Test
  void anOrdinaryTimeTakesItsZonesOffset() {
    var time = SourceTime.of(LocalDateTime.parse("2027-01-04T09:00"), TORONTO);

    assertThat(time.offset()).isEqualTo(WINTER);
    assertThat(time.instant()).isEqualTo(Instant.parse("2027-01-04T14:00:00Z"));
  }

  @Test
  void aTimeThatHappensTwiceMeansTheEarlierOne() {
    var time = SourceTime.of(LocalDateTime.parse("2027-11-07T01:30"), TORONTO);

    assertThat(time.offset()).isEqualTo(SUMMER);
    assertThat(time.instant()).isEqualTo(Instant.parse("2027-11-07T05:30:00Z"));
  }

  @Test
  void aStoredOffsetChoosesTheLaterOne() {
    var time = new SourceTime(LocalDateTime.parse("2027-11-07T01:30"), TORONTO, WINTER);

    assertThat(time.instant()).isEqualTo(Instant.parse("2027-11-07T06:30:00Z"));
  }

  @Test
  void aSkippedTimeIsRefusedWhenTyped() {
    assertThatThrownBy(() -> SourceTime.of(LocalDateTime.parse("2027-03-14T02:00"), TORONTO))
        .isInstanceOfSatisfying(
            Failure.class,
            failure ->
                assertThat(failure.fieldErrors())
                    .extracting(FieldError::code, FieldError::suggestion)
                    .containsExactly(
                        tuple(FieldError.Code.TIME_DOES_NOT_EXIST, "2027-03-14T03:00")));
  }

  @Test
  void theEdgesOfTheSkippedHourExist() {
    for (var local : new String[] {"2027-03-14T01:59", "2027-03-14T03:00"}) {
      assertThat(SourceTime.of(LocalDateTime.parse(local), TORONTO).local())
          .isEqualTo(LocalDateTime.parse(local));
    }
  }

  @Test
  void aStoredTimeThatIsNowSkippedMovesForward() {
    var time = new SourceTime(LocalDateTime.parse("2027-03-14T02:30"), TORONTO, WINTER);

    assertThat(time.instant()).isEqualTo(Instant.parse("2027-03-14T07:30:00Z"));
  }

  @Test
  void aStoredOffsetThatTheZoneNoLongerUsesIsIgnored() {
    var time =
        new SourceTime(
            LocalDateTime.parse("2027-01-04T09:00"),
            ZoneId.of("America/Vancouver"),
            ZoneOffset.ofHours(-8));

    assertThat(time.instant()).isEqualTo(Instant.parse("2027-01-04T16:00:00Z"));
  }
}
