package com.getshitdone.shared.web;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.getshitdone.shared.FieldError;
import java.util.List;

/** The body of every failure, as the contract defines it. */
record Problem(int status, String code, String title, List<Field> fieldErrors, String requestId) {

  /** {@code FieldError} in the contract, where {@code suggestion} is left out if there is none. */
  record Field(
      String field,
      FieldError.Code code,
      String message,
      @JsonInclude(JsonInclude.Include.NON_NULL) String suggestion) {}

  static Problem of(
      int status, String code, String title, List<FieldError> fieldErrors, String requestId) {
    var fields =
        fieldErrors.stream()
            .map(e -> new Field(e.field(), e.code(), e.message(), e.suggestion()))
            .toList();
    return new Problem(status, code, title, fields, requestId);
  }
}
