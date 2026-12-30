package com.getshitdone.calendar.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.getshitdone.calendar.application.CreateItemCommand.Sent;
import org.junit.jupiter.api.Test;

class CreateItemCommandTest {

  @Test
  void theSameDetailsGiveTheSameDigest() {
    assertThat(digest("EVENT", "Lab", "UTC")).isEqualTo(digest("EVENT", "Lab", "UTC"));
    assertThat(digest("EVENT", "Lab", "UTC")).hasSize(32);
  }

  @Test
  void movingTextFromOneFieldToAnotherChangesTheDigest() {
    assertThat(digest("EVENT", "ab", "c")).isNotEqualTo(digest("EVENT", "a", "bc"));
    assertThat(digest("EVENTa", "b", "c")).isNotEqualTo(digest("EVENT", "ab", "c"));
  }

  @Test
  void aMissingFieldIsNotAnEmptyOne() {
    assertThat(digest("EVENT", null, "")).isNotEqualTo(digest("EVENT", "", null));
  }

  /** Encoding the text first would turn every half character into the same question mark. */
  @Test
  void halfACharacterIsNotAQuestionMark() {
    assertThat(digest("EVENT", "\ud800", "UTC")).isNotEqualTo(digest("EVENT", "?", "UTC"));
  }

  @Test
  void theTitleIsNotInItsText() {
    assertThat(command("EVENT", "Private title", "UTC").toString()).doesNotContain("Private");
  }

  private static byte[] digest(String type, String title, String timezone) {
    return command(type, title, timezone).fingerprint();
  }

  private static CreateItemCommand command(String type, String title, String timezone) {
    return new CreateItemCommand(
        type, title, timezone, Sent.nothing(), Sent.nothing(), Sent.nothing(), null);
  }
}
