package com.getshitdone.support;

import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.zone.ZoneOffsetTransition;
import java.time.zone.ZoneRules;
import java.time.zone.ZoneRulesProvider;
import java.util.List;
import java.util.Map;
import java.util.NavigableMap;
import java.util.Set;
import java.util.TreeMap;

/**
 * A time zone whose clock rules a test changes, as a government does, so that no test depends on
 * the rules of the Java that runs it.
 */
public final class ShiftingZone extends ZoneRulesProvider {

  public static final String ID = "Test/Shifting";

  private static final ZoneOffset BEFORE = ZoneOffset.ofHours(-8);
  private static final ZoneOffset AFTER = ZoneOffset.ofHours(-7);

  private static volatile ZoneRules rules = ZoneRules.of(BEFORE);

  static {
    ZoneRulesProvider.registerProvider(new ShiftingZone());
  }

  private ShiftingZone() {}

  /** Adds the zone, and puts it at UTC-8 all year. */
  public static void reset() {
    rules = ZoneRules.of(BEFORE);
  }

  /** The zone is at UTC-7 all year from now on. */
  public static void moveToUtcMinus7() {
    rules = ZoneRules.of(AFTER);
  }

  /** The clocks now go forward one hour at this time, from UTC-8 to UTC-7. */
  public static void goForwardAt(LocalDateTime when) {
    rules =
        ZoneRules.of(
            BEFORE,
            BEFORE,
            List.of(),
            List.of(ZoneOffsetTransition.of(when, BEFORE, AFTER)),
            List.of());
  }

  @Override
  protected Set<String> provideZoneIds() {
    return Set.of(ID);
  }

  /** Null for a caller that would keep the rules, so that it asks again every time. */
  @Override
  protected ZoneRules provideRules(String zoneId, boolean forCaching) {
    return forCaching ? null : rules;
  }

  @Override
  protected NavigableMap<String, ZoneRules> provideVersions(String zoneId) {
    return new TreeMap<>(Map.of("test", rules));
  }
}
