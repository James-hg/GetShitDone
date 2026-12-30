package com.getshitdone.onboarding.web;

/** The body of {@code POST /auth/register}. The business rules are checked further in. */
record RegisterRequest(
    String email, String invitationToken, String password, String displayName, String timezone) {

  @Override
  public String toString() {
    return "RegisterRequest[redacted]";
  }
}
