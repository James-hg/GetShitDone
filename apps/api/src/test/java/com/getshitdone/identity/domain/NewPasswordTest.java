package com.getshitdone.identity.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;
import org.junit.jupiter.api.Test;

/** Acceptance case 8. */
class NewPasswordTest {

  /** One character, two bytes in UTF-8. */
  private static final String E_ACUTE = "é";

  /** One character, two Java chars, four bytes in UTF-8. */
  private static final String OTTER = "🦦";

  @Test
  void fifteenCharactersPassAndFourteenDoNot() {
    assertThat(NewPassword.of("a".repeat(15)).value()).hasSize(15);
    assertRefused("a".repeat(14), FieldError.Code.TOO_SHORT);
  }

  @Test
  void seventyTwoBytesPassAndSeventyThreeDoNot() {
    assertThat(NewPassword.of("a".repeat(72)).value()).hasSize(72);
    assertRefused("a".repeat(73), FieldError.Code.TOO_LONG);
    assertThat(NewPassword.of(E_ACUTE.repeat(36)).value()).hasSize(36);
    assertRefused(E_ACUTE.repeat(36) + "a", FieldError.Code.TOO_LONG);
  }

  /** Counted as characters, not as Java's two chars for each. */
  @Test
  void lengthIsCountedInCodePoints() {
    assertThat(NewPassword.of(OTTER.repeat(15))).isNotNull();
    assertRefused(OTTER.repeat(14), FieldError.Code.TOO_SHORT);
  }

  /** "e" and a combining accent become one character before anything is counted. */
  @Test
  void isConvertedToNfcFirst() {
    var decomposed = "é";

    assertThat(NewPassword.of(decomposed.repeat(36)).value()).isEqualTo(E_ACUTE.repeat(36));
    assertRefused(decomposed.repeat(14), FieldError.Code.TOO_SHORT);
  }

  @Test
  void isNotTrimmed() {
    var spaced = "  " + "a".repeat(15) + "  ";

    assertThat(NewPassword.of(spaced).value()).isEqualTo(spaced);
  }

  @Test
  void isRequired() {
    assertRefused(null, FieldError.Code.REQUIRED);
    assertRefused("", FieldError.Code.REQUIRED);
  }

  private static void assertRefused(String raw, FieldError.Code code) {
    assertThatThrownBy(() -> NewPassword.of(raw))
        .isInstanceOfSatisfying(
            Failure.class,
            failure ->
                assertThat(failure.fieldErrors())
                    .singleElement()
                    .satisfies(error -> {
                      assertThat(error.field()).isEqualTo("password");
                      assertThat(error.code()).isEqualTo(code);
                    }));
  }
}
