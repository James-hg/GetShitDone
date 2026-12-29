package com.getshitdone.identity.web;

/** The body of {@code POST /auth/login}. */
record LoginRequest(String email, String password) {

  @Override
  public String toString() {
    return "LoginRequest[redacted]";
  }
}
