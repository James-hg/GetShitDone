package com.getshitdone.identity.domain;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldError;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;

/**
 * The secret in an invitation link. Only its digest is stored, so a leaked database holds no usable
 * link. A fast digest is safe because the token cannot be guessed.
 */
public final class InvitationToken {

  private static final int RANDOM_BYTES = 32;

  private final String value;

  private InvitationToken(String value) {
    this.value = value;
  }

  public static InvitationToken generate(SecureRandom random) {
    var bytes = new byte[RANDOM_BYTES];
    random.nextBytes(bytes);
    return new InvitationToken(Base64.getUrlEncoder().withoutPadding().encodeToString(bytes));
  }

  /**
   * A token that someone presented. Only a missing one is a field error. Any other text is looked
   * up, and is simply not found if it was never issued.
   */
  public static InvitationToken of(String presented) {
    if (presented == null || presented.isBlank()) {
      throw Failure.invalidField(
          "invitationToken", FieldError.Code.REQUIRED, "Open your invitation link again");
    }
    return new InvitationToken(presented);
  }

  public String value() {
    return value;
  }

  /** SHA-256 of the token as it appears in the link. */
  public byte[] digest() {
    try {
      return MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
    } catch (NoSuchAlgorithmException impossible) {
      throw new IllegalStateException("Every Java has SHA-256", impossible);
    }
  }

  @Override
  public String toString() {
    return "InvitationToken[redacted]";
  }
}
