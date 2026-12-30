package com.getshitdone.onboarding.application;

/** A request to register, as typed. */
public record RegisterCommand(
    String email, String invitationToken, String password, String displayName, String timezone) {

  @Override
  public String toString() {
    return "RegisterCommand[redacted]";
  }
}
