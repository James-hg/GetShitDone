package com.getshitdone.shared;

import java.util.List;

/**
 * A request that the business rules refuse. It is unchecked, so a transaction rolls back when it is
 * thrown. It knows nothing about HTTP.
 */
public class Failure extends RuntimeException {

  public enum Kind {
    /** What was asked for cannot be accepted as it is. */
    INVALID
  }

  private final Kind kind;
  private final String code;
  private final transient List<FieldError> fieldErrors;

  public Failure(Kind kind, String code) {
    this(kind, code, List.of());
  }

  private Failure(Kind kind, String code, List<FieldError> fieldErrors) {
    super(code);
    this.kind = kind;
    this.code = code;
    this.fieldErrors = List.copyOf(fieldErrors);
  }

  public static Failure invalidFields(List<FieldError> fieldErrors) {
    return new Failure(Kind.INVALID, "INVALID_FIELDS", fieldErrors);
  }

  public static Failure invalidField(String field, FieldError.Code code, String message) {
    return invalidFields(List.of(new FieldError(field, code, message)));
  }

  public Kind kind() {
    return kind;
  }

  public String code() {
    return code;
  }

  public List<FieldError> fieldErrors() {
    return fieldErrors;
  }
}
