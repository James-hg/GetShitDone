package com.getshitdone.shared;

/**
 * One thing wrong with one field. {@code message} is shown to the person, so it holds no value.
 *
 * @param suggestion a value that would be accepted, or null
 */
public record FieldError(String field, Code code, String message, String suggestion) {

  public enum Code {
    REQUIRED,
    TOO_SHORT,
    TOO_LONG,
    INVALID_FORMAT,
    ALREADY_USED,
    UNKNOWN,
    OUT_OF_RANGE,
    NOT_AFTER_START,
    TIME_DOES_NOT_EXIST,
    /** The thing does not have this field. */
    NOT_ALLOWED
  }

  public FieldError(String field, Code code, String message) {
    this(field, code, message, null);
  }
}
