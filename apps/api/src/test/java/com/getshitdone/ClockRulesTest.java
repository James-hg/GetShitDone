package com.getshitdone;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

/** Stored times are local, so a Java with old clock rules derives wrong instants (ADR 0002). */
class ClockRulesTest {

  @Test
  void vancouverIsAtMinusSevenInJanuary2027() {
    var offset =
        LocalDateTime.of(2027, 1, 4, 9, 0).atZone(ZoneId.of("America/Vancouver")).getOffset();

    assertThat(offset)
        .as(
            "Java %s predates British Columbia's 2026 clock change. Use JDK 25.0.4 or later.",
            Runtime.version())
        .isEqualTo(ZoneOffset.ofHours(-7));
  }
}
