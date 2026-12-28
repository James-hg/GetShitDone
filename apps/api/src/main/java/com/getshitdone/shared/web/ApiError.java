package com.getshitdone.shared.web;

/** The failures that come from HTTP and security, not from a business rule. */
public enum ApiError {
  MALFORMED_REQUEST(400, "The request could not be read"),
  UNAUTHENTICATED(401, "Log in to continue"),
  CSRF_INVALID(403, "This page is out of date. Reload it and try again"),
  NOT_FOUND(404, "Not found"),
  METHOD_NOT_ALLOWED(405, "Method not allowed"),
  INTERNAL(500, "Something went wrong");

  private final int status;
  private final String title;

  ApiError(int status, String title) {
    this.status = status;
    this.title = title;
  }

  int status() {
    return status;
  }

  String title() {
    return title;
  }
}
