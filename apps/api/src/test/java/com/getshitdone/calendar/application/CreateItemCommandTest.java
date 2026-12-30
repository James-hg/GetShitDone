package com.getshitdone.calendar.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.getshitdone.calendar.application.CreateItemCommand.Sent;
import java.util.HexFormat;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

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

  /** Computed by the code as it was before all-day items, with and without the V009 fields. */
  @ParameterizedTest
  @CsvSource({
    ", , , 00f5c111a69acc47f767cdd3633a87ee469e0bd628d78035aec6c477665ed02a",
    "false, Bring the slides, Room 1,"
        + " 0663d528f6567a196cc84667ec6b330242804bc8c5a28ad3d636fd00d65f8a79"
  })
  void aRequestWithoutTheAllDayFieldsKeepsTheDigestThatItHad(
      Boolean blocks, String description, String location, String expected) {
    var command =
        new CreateItemCommand(
            "EVENT",
            blocks == null ? "Java lecture" : "Java lab",
            null,
            Sent.nothing(),
            Sent.nothing(),
            "America/Vancouver",
            new Sent<>(blocks == null ? "2027-01-04T09:00" : "2027-01-05T09:00", null),
            new Sent<>(blocks == null ? "2027-01-04T11:00" : "2027-01-05T11:00", null),
            Sent.nothing(),
            null,
            blocks,
            description,
            location);

    assertThat(HexFormat.of().formatHex(command.fingerprint())).isEqualTo(expected);
  }

  /** The all-day fields add three parts, as the V009 fields do. Neither can pass for the other. */
  @Test
  void theAllDayFieldsChangeTheDigestAndCannotBePassedOffAsOthers() {
    var digests =
        Stream.of(
                days(null, null, null, null, null, null),
                days(true, null, null, null, null, null),
                days(false, null, null, null, null, null),
                days(null, "true", null, null, null, null),
                days(null, null, "true", null, null, null),
                days(null, null, null, true, null, null),
                days(null, null, null, null, "true", null),
                days(null, null, null, null, null, "true"),
                days(true, "2027-01-05", "2027-01-06", null, null, null),
                days(true, "2027-01-05", "2027-01-07", null, null, null),
                days(true, "2027-01-06", "2027-01-07", null, null, null))
            .map(command -> HexFormat.of().formatHex(command.fingerprint()));

    assertThat(digests).doesNotHaveDuplicates();
  }

  private static CreateItemCommand days(
      Boolean allDay,
      String startDate,
      String endDate,
      Boolean blocks,
      String description,
      String location) {
    return new CreateItemCommand(
        "EVENT",
        "Reading week",
        allDay,
        new Sent<>(startDate, null),
        new Sent<>(endDate, null),
        null,
        Sent.nothing(),
        Sent.nothing(),
        Sent.nothing(),
        null,
        blocks,
        description,
        location);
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
        null,
        Sent.nothing(),
        Sent.nothing(),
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
        null,
        Sent.nothing(),
        Sent.nothing(),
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
