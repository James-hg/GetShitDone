package com.getshitdone.shared;

import java.time.Duration;
import java.util.List;

/**
 * A request that the business rules refuse. It is unchecked, so a transaction rolls back when it is
 * thrown. It knows nothing about HTTP.
 */
public class Failure extends RuntimeException {

  public enum Kind {
    /** What was asked for cannot be accepted as it is. */
    INVALID,
    /** There is no such thing, or it belongs to somebody else. The two look the same. */
    NOT_FOUND,
    /** What was asked for clashes with what was done before. */
    CONFLICT,
    /** What was asked for was made from a version that has been replaced. */
    OUT_OF_DATE,
    /** A change did not say which version it was made from. */
    VERSION_MISSING,
    /** It is not known who is asking. */
    UNAUTHENTICATED,
    /** Asking is allowed again later. */
    TOO_MANY
  }

  private final Kind kind;
  private final String code;
  private final transient List<FieldError> fieldErrors;
  private final Duration retryAfter;

  public Failure(Kind kind, String code) {
    this(kind, code, List.of(), null);
  }

  private Failure(Kind kind, String code, List<FieldError> fieldErrors, Duration retryAfter) {
    super(code);
    this.kind = kind;
    this.code = code;
    this.fieldErrors = List.copyOf(fieldErrors);
    this.retryAfter = retryAfter;
  }

  public static Failure invalidFields(List<FieldError> fieldErrors) {
    return new Failure(Kind.INVALID, "INVALID_FIELDS", fieldErrors, null);
  }

  public static Failure tooMany(String code, Duration retryAfter) {
    return new Failure(Kind.TOO_MANY, code, List.of(), retryAfter);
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

  /** How long to wait before asking again. Null unless the kind is {@link Kind#TOO_MANY}. */
  public Duration retryAfter() {
    return retryAfter;
  }
}
