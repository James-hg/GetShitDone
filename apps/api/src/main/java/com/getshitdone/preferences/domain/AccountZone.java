package com.getshitdone.preferences.domain;

import com.getshitdone.shared.RegionZone;

/** The time zone of an account, checked by {@link RegionZone}. */
public final class AccountZone {

  private final String value;

  private AccountZone(String value) {
    this.value = value;
  }

  public static AccountZone of(String raw) {
    return new AccountZone(RegionZone.of(raw).name());
  }

  public String value() {
    return value;
  }

  @Override
  public String toString() {
    return value;
  }
}
