package com.getshitdone.calendar.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.getshitdone.calendar.application.CreateItemCommand.Sent;
import java.util.HexFormat;
import java.util.stream.Stream;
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

  /**
   * Computed by the code as it was before descriptions, locations and blocking availability, so
   * that a key claimed before the upgrade still replays.
   */
  @Test
  void aRequestWithoutTheNewFieldsKeepsItsOldDigest() {
    assertThat(HexFormat.of().formatHex(example(null, null, null).fingerprint()))
        .isEqualTo("5bfc4a75bf18f937a473c8246ae2a934c659c8ff1edc18c1fff57495927f8f3d");
  }

  @Test
  void eachNewFieldChangesTheDigestAndTheyCannotBeConfused() {
    var digests =
        Stream.of(
                example(null, null, null),
                example(true, null, null),
                example(false, null, null),
                example(null, "true", null),
                example(null, null, "true"),
                example(null, "", null),
                example(null, null, ""))
            .map(command -> HexFormat.of().formatHex(command.fingerprint()));

    assertThat(digests).doesNotHaveDuplicates();
  }

  private static CreateItemCommand example(Boolean blocks, String description, String location) {
    return new CreateItemCommand(
        "EVENT",
        "Java lecture",
        "America/Vancouver",
        new Sent<>("2027-01-04T09:00", null),
        new Sent<>("2027-01-04T11:00", null),
        new Sent<>("5f0c8a52-6d0f-4f0e-9a55-0c5d3c1f7b11", null),
        null,
        blocks,
        description,
        location);
  }

  private static byte[] digest(String type, String title, String timezone) {
    return command(type, title, timezone).fingerprint();
  }

  private static CreateItemCommand command(String type, String title, String timezone) {
    return new CreateItemCommand(
        type,
        title,
        timezone,
        Sent.nothing(),
        Sent.nothing(),
        Sent.nothing(),
        null,
        null,
        null,
        null);
  }
}
