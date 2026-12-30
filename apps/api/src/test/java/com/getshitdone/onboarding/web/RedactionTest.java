package com.getshitdone.onboarding.web;

import static org.assertj.core.api.Assertions.assertThat;

import com.getshitdone.identity.NewAccount;
import com.getshitdone.identity.domain.Account;
import com.getshitdone.identity.domain.InvitationToken;
import com.getshitdone.identity.domain.NewPassword;
import com.getshitdone.onboarding.application.RegisterCommand;
import com.getshitdone.shared.OwnerId;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Every type that holds a password or a token. It sits here to reach the request body. */
class RedactionTest {

  private static final String PASSWORD = "seven quiet otters";
  private static final String TOKEN = "the-secret-token";

  @Test
  void printingThemShowsNeitherPasswordNorToken() {
    var holders =
        List.of(
            new RegisterRequest("sam@example.com", TOKEN, PASSWORD, "Sam", "UTC"),
            new RegisterCommand("sam@example.com", TOKEN, PASSWORD, "Sam", "UTC"),
            new NewAccount("sam@example.com", TOKEN, PASSWORD, "Sam"),
            NewPassword.of(PASSWORD),
            new Account(new OwnerId(UUID.randomUUID()), "sam@example.com", PASSWORD, "Sam"),
            InvitationToken.of(TOKEN));

    assertThat(holders)
        .allSatisfy(holder -> assertThat(holder.toString()).doesNotContain(PASSWORD, TOKEN));
  }
}
