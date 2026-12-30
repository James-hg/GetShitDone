package com.getshitdone.calendar.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;

class CategoryValuesTest {

  @Test
  void aNameIsTrimmedAndComposed() {
    assertThat(CategoryName.of("  Cafe\u0301 \t").value()).isEqualTo("Caf\u00e9");
  }

  @Test
  void aNameHasOneToFiftyCharactersNotJavaChars() {
    var fifty = "\ud83c\udf31".repeat(50);

    assertThat(CategoryName.of(fifty).value()).isEqualTo(fifty);
    assertRefused(() -> CategoryName.of(fifty + "a"), "name", FieldError.Code.TOO_LONG);
    assertRefused(() -> CategoryName.of("   "), "name", FieldError.Code.REQUIRED);
    assertRefused(() -> CategoryName.of(null), "name", FieldError.Code.REQUIRED);
  }

  @Test
  void aNameHoldsNothingThatCannotBeStoredOrSeen() {
    assertRefused(() -> CategoryName.of("a\u0000b"), "name", FieldError.Code.INVALID_FORMAT);
    assertRefused(() -> CategoryName.of("a\nb"), "name", FieldError.Code.INVALID_FORMAT);
    assertRefused(() -> CategoryName.of("a\ud800b"), "name", FieldError.Code.INVALID_FORMAT);
  }

  @Test
  void aColorIsSixHexDigitsAndKeptLowercase() {
    assertThat(CategoryColor.of("#ABCDEF").value()).isEqualTo("#abcdef");
    assertThat(CategoryColor.of("#09aF3c").value()).isEqualTo("#09af3c");
    for (var bad : new String[] {"red", "#abc", "abcdef", "#abcdeg", "#abcdef0", " #abcdef"}) {
      assertRefused(() -> CategoryColor.of(bad), "color", FieldError.Code.INVALID_FORMAT);
    }
    assertRefused(() -> CategoryColor.of(null), "color", FieldError.Code.REQUIRED);
    assertRefused(() -> CategoryColor.of(""), "color", FieldError.Code.REQUIRED);
  }

  @Test
  void workloadMustBeSaid() {
    assertThat(Category.requireWorkload(false)).isFalse();
    assertThat(Category.requireWorkload(true)).isTrue();
    assertRefused(
        () -> Category.requireWorkload(null), "countsTowardWorkload", FieldError.Code.REQUIRED);
  }

  private static void assertRefused(ThrowingCallable call, String field, FieldError.Code code) {
    assertThatThrownBy(call)
        .isInstanceOfSatisfying(
            Failure.class,
            failure ->
                assertThat(failure.fieldErrors())
                    .extracting(FieldError::field, FieldError::code)
                    .containsExactly(tuple(field, code)));
  }
}
