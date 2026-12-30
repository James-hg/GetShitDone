package com.getshitdone.shared;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.ZoneId;
import org.junit.jupiter.api.Test;

/** The refusals are tested through AccountZoneTest, which uses this check. */
class RegionZoneTest {

  /** A saved name must come back as it was sent. */
  @Test
  void everyKnownNameIsKeptAsItIs() {
    assertThat(ZoneId.getAvailableZoneIds())
        .hasSizeGreaterThan(500)
        .allSatisfy(name -> assertThat(RegionZone.of(name).name()).isEqualTo(name));
  }
}
