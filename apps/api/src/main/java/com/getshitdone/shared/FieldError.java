package com.getshitdone.shared;

/** One thing wrong with one field. {@code message} is shown to the person, so it holds no value. */
public record FieldError(String field, Code code, String message) {

  public enum Code {
    REQUIRED,
    TOO_SHORT,
    TOO_LONG,
    INVALID_FORMAT,
    ALREADY_USED
  }
}
