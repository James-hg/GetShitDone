package com.getshitdone.identity.domain;

import com.getshitdone.shared.OwnerId;

/** A stored account. It holds the password hash, so it never leaves the identity module. */
public record Account(OwnerId id, String email, String passwordHash, String displayName) {

  /** A record prints all of its fields by default, which would put the hash in a log. */
  @Override
  public String toString() {
    return "Account[id=" + id.value() + "]";
  }
}
