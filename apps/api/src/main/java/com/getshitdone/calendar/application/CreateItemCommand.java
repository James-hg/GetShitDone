package com.getshitdone.calendar.application;

import java.nio.ByteBuffer;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

/**
 * What a person asked to save, not yet checked. Any part of it may be null. Text is kept exactly as
 * it was sent, because {@link #fingerprint} covers it that way.
 */
public record CreateItemCommand(
    String type,
    String title,
    Boolean allDay,
    Sent<LocalDate> startDate,
    Sent<LocalDate> endDate,
    String timezone,
    Sent<LocalDateTime> startLocal,
    Sent<LocalDateTime> endLocal,
    Sent<UUID> categoryId,
    Boolean countsTowardWorkload,
    Boolean blocksAvailability,
    String description,
    String location) {

  /** A value that was read from text. Both are null if it was not sent. */
  public record Sent<T>(String text, T value) {

    public static <T> Sent<T> nothing() {
      return new Sent<>(null, null);
    }
  }

  /** A SHA-256 digest that differs if any field differs. */
  byte[] fingerprint() {
    MessageDigest sha;
    try {
      sha = MessageDigest.getInstance("SHA-256");
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
    add(sha, type);
    add(sha, title);
    add(sha, timezone);
    add(sha, startLocal.text());
    add(sha, endLocal.text());
    add(sha, categoryId.text());
    add(sha, countsTowardWorkload == null ? null : countsTowardWorkload.toString());
    // Added only if one was sent, so that a request without them keeps the digest that it had
    // before they existed, and a key claimed then still replays.
    if (blocksAvailability != null || description != null || location != null) {
      add(sha, blocksAvailability == null ? null : blocksAvailability.toString());
      add(sha, description);
      add(sha, location);
    }
    // The same for the fields of all-day items, which came later still.
    if (allDay != null || startDate.text() != null || endDate.text() != null) {
      // A length that no field has, so that these cannot be taken for the three above.
      sha.update(ByteBuffer.allocate(Integer.BYTES).putInt(0, -2));
      add(sha, allDay == null ? null : allDay.toString());
      add(sha, startDate.text());
      add(sha, endDate.text());
    }
    return sha.digest();
  }

  /** Titles are private, so they stay out of logs. */
  @Override
  public String toString() {
    return "CreateItemCommand[redacted]";
  }

  /**
   * The length goes first, so that text cannot move from one field to the next unnoticed. A field
   * that was not sent has a length no text has. Characters are added as they are: encoding them
   * would replace half a character by a question mark.
   */
  private static void add(MessageDigest sha, String field) {
    var length = field == null ? -1 : field.length();
    var bytes = ByteBuffer.allocate(Integer.BYTES + Character.BYTES * Math.max(length, 0));
    bytes.putInt(length);
    if (field != null) {
      field.chars().forEach(c -> bytes.putChar((char) c));
    }
    sha.update(bytes.array());
  }
}
