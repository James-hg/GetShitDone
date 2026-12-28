package com.getshitdone.onboarding.web;

import static org.assertj.core.api.Assertions.assertThat;

import com.getshitdone.identity.NewAccount;
import com.getshitdone.identity.domain.InvitationToken;
import com.getshitdone.identity.domain.NewPassword;
import com.getshitdone.onboarding.application.RegisterCommand;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Every type that holds a password or a token. It sits here to reach the request body. */
class RedactionTest {

  private static final String PASSWORD = "seven quiet otters";
  private static final String TOKEN = "the-secret-token";

  @Test
  void printingThemShowsNeitherPasswordNorToken() {
    var holders =
        List.of(
            new RegisterRequest("sam@example.com", TOKEN, PASSWORD, "Sam"),
            new RegisterCommand("sam@example.com", TOKEN, PASSWORD, "Sam"),
            new NewAccount("sam@example.com", TOKEN, PASSWORD, "Sam"),
            NewPassword.of(PASSWORD),
            InvitationToken.of(TOKEN));

    assertThat(holders)
        .allSatisfy(holder -> assertThat(holder.toString()).doesNotContain(PASSWORD, TOKEN));
  }
}
