package com.getshitdone.identity.web;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class LoginRedactionTest {

  @Test
  void printingALoginRequestShowsNoPassword() {
    var request = new LoginRequest("sam@example.com", "seven quiet otters");

    assertThat(request.toString()).doesNotContain("seven quiet otters");
  }
}
