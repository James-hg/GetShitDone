package com.getshitdone.identity.application;

import com.getshitdone.identity.domain.NewPassword;

public interface PasswordHasher {

  /** Deliberately slow, so callers check everything cheaper first. */
  String hash(NewPassword password);

  /**
   * Whether {@code password} is the one {@code hash} was made from. As slow as {@link #hash}. The
   * password must already be in {@link NewPassword#standardForm standard form}.
   */
  boolean matches(String password, String hash);
}
