package com.getshitdone.identity;

/** What a person typed to create an account. Nothing here has been checked yet. */
public record NewAccount(
    String email, String invitationToken, String password, String displayName) {

  /** A record prints all of its fields by default, which would put the password in a log. */
  @Override
  public String toString() {
    return "NewAccount[redacted]";
  }
}
