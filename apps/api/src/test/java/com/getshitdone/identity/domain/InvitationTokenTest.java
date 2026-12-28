package com.getshitdone.identity.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import org.junit.jupiter.api.Test;

class InvitationTokenTest {

  @Test
  void isThirtyTwoRandomBytesThatFitInALink() {
    var random = new SecureRandom();

    var first = InvitationToken.generate(random).value();
    var second = InvitationToken.generate(random).value();

    assertThat(first).matches("[A-Za-z0-9_-]{43}").isNotEqualTo(second);
    assertThat(Base64.getUrlDecoder().decode(first)).hasSize(32);
  }

  @Test
  void digestIsSha256() {
    assertThat(HexFormat.of().formatHex(InvitationToken.of("abc").digest()))
        .isEqualTo("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  }
}
