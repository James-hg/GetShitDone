package com.getshitdone.identity.application;

import com.getshitdone.identity.domain.NewPassword;

public interface PasswordHasher {

  /** Deliberately slow, so callers check everything cheaper first. */
  String hash(NewPassword password);
}
