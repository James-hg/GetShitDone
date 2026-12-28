package com.getshitdone.onboarding.application;

/** A request to register, as typed. */
public record RegisterCommand(
    String email, String invitationToken, String password, String displayName) {

  @Override
  public String toString() {
    return "RegisterCommand[redacted]";
  }
}
