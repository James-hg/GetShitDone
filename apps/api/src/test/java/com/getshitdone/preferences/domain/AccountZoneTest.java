package com.getshitdone.preferences.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

class AccountZoneTest {

  @ParameterizedTest
  @ValueSource(strings = {"America/Vancouver", "Asia/Calcutta", "Asia/Kolkata", "UTC"})
  void regionNamesAreKeptAsSent(String name) {
    assertThat(AccountZone.of(name).value()).isEqualTo(name);
  }

  @ParameterizedTest
  @NullAndEmptySource
  @ValueSource(strings = {"  "})
  void aMissingZoneIsRequired(String name) {
    assertRefused(name, FieldError.Code.REQUIRED);
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "+02:00",
        "Z",
        "UTC+2",
        "Mars/Base",
        "america/vancouver",
        " America/Vancouver",
        "PST"
      })
  void anythingElseIsInvalid(String name) {
    assertRefused(name, FieldError.Code.INVALID_FORMAT);
  }

  @Test
  void refusalsNameTheFieldAndNotTheValue() {
    assertThatThrownBy(() -> AccountZone.of("Mars/Base"))
        .isInstanceOfSatisfying(
            Failure.class,
            failure ->
                assertThat(failure.fieldErrors())
                    .allSatisfy(error -> assertThat(error.message()).doesNotContain("Mars")));
  }

  private static void assertRefused(String name, FieldError.Code code) {
    assertThatThrownBy(() -> AccountZone.of(name))
        .isInstanceOfSatisfying(
            Failure.class,
            failure ->
                assertThat(failure.fieldErrors())
                    .extracting(FieldError::field, FieldError::code)
                    .containsExactly(tuple("timezone", code)));
  }
}
