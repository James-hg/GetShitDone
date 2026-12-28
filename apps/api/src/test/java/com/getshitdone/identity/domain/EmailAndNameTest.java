package com.getshitdone.identity.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;
import java.util.Locale;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class EmailAndNameTest {

  @Test
  void emailIsTrimmedAndLowercased() {
    assertThat(EmailAddress.of("  Sam@Example.COM\t").value()).isEqualTo("sam@example.com");
  }

  /** In Turkish, a capital I lowercases to a letter without a dot. */
  @Test
  void emailIsLowercasedTheSameWhateverTheMachinesLanguage() {
    var before = Locale.getDefault();
    Locale.setDefault(Locale.forLanguageTag("tr"));
    try {
      assertThat(EmailAddress.of("I@EXAMPLE.COM").value()).isEqualTo("i@example.com");
    } finally {
      Locale.setDefault(before);
    }
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "sam",
        "@example.com",
        "sam@",
        "sam@@example.com",
        "sam smith@example.com",
        "sam@exa\u0000mple.com",
        "sam​@example.com"
      })
  void malformedEmailIsRefused(String raw) {
    assertRefused(() -> EmailAddress.of(raw), "email", FieldError.Code.INVALID_FORMAT);
  }

  @Test
  void emailHasAtMost254Characters() {
    var domain = "@example.com";

    assertThat(EmailAddress.of("a".repeat(254 - domain.length()) + domain)).isNotNull();
    assertRefused(
        () -> EmailAddress.of("a".repeat(255 - domain.length()) + domain),
        "email",
        FieldError.Code.TOO_LONG);
    assertRefused(() -> EmailAddress.of("  "), "email", FieldError.Code.REQUIRED);
    assertRefused(() -> EmailAddress.of(null), "email", FieldError.Code.REQUIRED);
  }

  @Test
  void displayNameIsTrimmedAndHasOneToAHundredCharacters() {
    assertThat(DisplayName.of("  Sam O'Hare  ").value()).isEqualTo("Sam O'Hare");
    assertThat(DisplayName.of("🦦".repeat(100))).isNotNull();
    assertRefused(() -> DisplayName.of("a".repeat(101)), "displayName", FieldError.Code.TOO_LONG);
    assertRefused(() -> DisplayName.of("   "), "displayName", FieldError.Code.REQUIRED);
    assertRefused(() -> DisplayName.of(null), "displayName", FieldError.Code.REQUIRED);
  }

  /** PostgreSQL cannot store a NUL, so it must not get as far as the database. */
  @ParameterizedTest
  @ValueSource(strings = {"Sam\u0000", "Sam\nSmith", "Sam\ud800"})
  void displayNameWithHiddenCharactersIsRefused(String raw) {
    assertRefused(() -> DisplayName.of(raw), "displayName", FieldError.Code.INVALID_FORMAT);
  }

  private static void assertRefused(Runnable check, String field, FieldError.Code code) {
    assertThatThrownBy(check::run)
        .isInstanceOfSatisfying(
            Failure.class,
            failure ->
                assertThat(failure.fieldErrors())
                    .singleElement()
                    .satisfies(error -> {
                      assertThat(error.field()).isEqualTo(field);
                      assertThat(error.code()).isEqualTo(code);
                    }));
  }
}
