package com.getshitdone;

import static org.assertj.core.api.Assertions.assertThat;

import com.getshitdone.identity.application.InvitationService;
import com.getshitdone.identity.domain.EmailAddress;
import com.getshitdone.support.Browser;
import com.getshitdone.support.Database;
import com.getshitdone.support.Http;
import org.junit.jupiter.api.Test;
import org.springframework.boot.SpringApplication;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.jdbc.core.simple.JdbcClient;

/** Acceptance case 3: the whole application is stopped and started again. */
class RestartTest {

  @Test
  void aSessionSurvivesARestart() {
    String cookie;
    try (var first = start()) {
      first
          .getBean(JdbcClient.class)
          .sql("truncate users, allowed_accounts, spring_session cascade")
          .update();
      var http = httpFor(first);
      var token =
          first.getBean(InvitationService.class).invite(EmailAddress.of("sam@example.com")).value();
      http.register("sam@example.com", token, "seven quiet otters", "Sam");
      var before = new Browser(http);
      assertThat(before.logIn("sam@example.com", "seven quiet otters").status()).isEqualTo(200);
      cookie = before.cookie("__Host-session");
    }
    assertThat(cookie).isNotBlank();

    try (var second = start()) {
      // A new port, so a new client, holding the cookie from before.
      var after = new Browser(httpFor(second));
      after.setCookie("__Host-session", cookie);

      var me = after.get("/api/v1/me");

      assertThat(me.status()).isEqualTo(200);
      assertThat(me.<String>read("$.email")).isEqualTo("sam@example.com");
    }
  }

  private static ConfigurableApplicationContext start() {
    var container = Database.container();
    return SpringApplication.run(
        GetShitDoneApplication.class,
        "--server.port=0",
        "--spring.datasource.url=" + container.getJdbcUrl(),
        "--spring.datasource.username=" + container.getUsername(),
        "--spring.datasource.password=" + container.getPassword());
  }

  private static Http httpFor(ConfigurableApplicationContext context) {
    var port = context.getEnvironment().getRequiredProperty("local.server.port", Integer.class);
    return new Http(port, "__Host-csrf");
  }
}
