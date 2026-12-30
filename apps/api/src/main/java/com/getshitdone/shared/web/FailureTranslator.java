package com.getshitdone.shared.web;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.TypeMismatchException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import tools.jackson.databind.json.JsonMapper;

/**
 * Turns every failure into the contract's error format, and logs it once. It writes to the response
 * directly, so the caller's {@code Accept} header cannot change the format.
 *
 * <p>Only an unexpected exception is logged in full. The message of a parsing error can quote the
 * request, and so a password.
 */
@RestControllerAdvice
public class FailureTranslator {

  static final String REQUEST_ID = "requestId";

  private static final Logger log = LoggerFactory.getLogger(FailureTranslator.class);

  /** Titles for the codes that business rules use. */
  private static final Map<String, String> TITLES =
      Map.ofEntries(
          Map.entry("ALREADY_SAVED", "This was already saved"),
          Map.entry("CHANGED_SINCE", "This has changed since you opened it"),
          Map.entry("VERSION_REQUIRED", "Say which version you changed"),
          Map.entry("UNDO_UNAVAILABLE", "This can no longer be undone"),
          Map.entry("INVALID_FIELDS", "Some fields need attention"),
          Map.entry("INVITATION_INVALID", "This invitation cannot be used"),
          Map.entry("BAD_CREDENTIALS", "The email or password is wrong"),
          Map.entry("TOO_MANY_ATTEMPTS", "Too many attempts. Try again later"),
          Map.entry("TOO_MANY_RESULTS", "Too many events in these dates"),
          Map.entry("UNAUTHENTICATED", ApiError.UNAUTHENTICATED.title()),
          Map.entry("NOT_FOUND", ApiError.NOT_FOUND.title()));

  private final JsonMapper json;

  FailureTranslator(JsonMapper json) {
    this.json = json;
  }

  public void write(HttpServletRequest request, HttpServletResponse response, ApiError error)
      throws IOException {
    write(request, response, error.status(), error.name(), error.title(), List.of());
  }

  @ExceptionHandler
  void refused(Failure failure, HttpServletRequest request, HttpServletResponse response)
      throws IOException {
    var status =
        switch (failure.kind()) {
          case INVALID -> 422;
          case NOT_FOUND -> 404;
          case CONFLICT -> 409;
          case OUT_OF_DATE -> 412;
          case VERSION_MISSING -> 428;
          case UNAUTHENTICATED -> 401;
          case TOO_MANY -> 429;
        };
    if (failure.retryAfter() != null) {
      // Whole seconds, rounded up, so that nobody is told to come back too early.
      var seconds = failure.retryAfter().plusNanos(999_999_999).toSeconds();
      response.setHeader(HttpHeaders.RETRY_AFTER, Long.toString(seconds));
    }
    var title = TITLES.getOrDefault(failure.code(), "The request was refused");
    write(request, response, status, failure.code(), title, failure.fieldErrors());
  }

  @ExceptionHandler({HttpMessageNotReadableException.class, TypeMismatchException.class})
  void unreadable(HttpServletRequest request, HttpServletResponse response) throws IOException {
    write(request, response, ApiError.MALFORMED_REQUEST);
  }

  @ExceptionHandler
  void unexpected(Exception e, HttpServletRequest request, HttpServletResponse response)
      throws IOException {
    // Spring's own refusals, such as an unknown path, say which status they mean.
    if (e instanceof ErrorResponse refusal && refusal.getStatusCode().is4xxClientError()) {
      var allowed = refusal.getHeaders().getFirst(HttpHeaders.ALLOW);
      if (allowed != null) {
        response.setHeader(HttpHeaders.ALLOW, allowed);
      }
      write(request, response, forStatus(refusal.getStatusCode().value()));
      return;
    }
    log.error("Unexpected failure: {} {}", request.getMethod(), request.getRequestURI(), e);
    write(request, response, ApiError.INTERNAL);
  }

  /** The nearest code in the contract to an HTTP status that something else chose. */
  static ApiError forStatus(int status) {
    return switch (status) {
      case 401 -> ApiError.UNAUTHENTICATED;
      case 404 -> ApiError.NOT_FOUND;
      case 405 -> ApiError.METHOD_NOT_ALLOWED;
      default -> status < 500 ? ApiError.MALFORMED_REQUEST : ApiError.INTERNAL;
    };
  }

  private void write(
      HttpServletRequest request,
      HttpServletResponse response,
      int status,
      String code,
      String title,
      List<FieldError> fieldErrors)
      throws IOException {
    log.info(
        "Request failed: {} {} -> {} {}",
        request.getMethod(),
        request.getRequestURI(),
        status,
        code);
    if (response.isCommitted()) {
      return;
    }
    var requestId = (String) request.getAttribute(REQUEST_ID);
    response.setStatus(status);
    response.setContentType("application/problem+json");
    response
        .getOutputStream()
        .write(json.writeValueAsBytes(Problem.of(status, code, title, fieldErrors, requestId)));
  }
}
