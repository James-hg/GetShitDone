package com.getshitdone;

import static org.assertj.core.api.Assertions.assertThat;

import com.getshitdone.identity.infrastructure.InviteCommand;
import com.getshitdone.support.Database;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

/** The command as it runs from the command line, with its own start of the application. */
@ExtendWith(OutputCaptureExtension.class)
class InviteCommandTest {

  private static final String ORIGIN = "http://localhost:4310";
  private static final Pattern LINK =
      Pattern.compile(Pattern.quote(ORIGIN) + "/register#invite=([A-Za-z0-9_-]{43})\\R");

  /** A database of its own, migrated as the server would have left it. */
  private static String url;

  @BeforeAll
  static void migrate() throws SQLException {
    url = createDatabase("invite_command");
    org.flywaydb.core.Flyway.configure().dataSource(url, user(), password()).load().migrate();
  }

  @BeforeEach
  void empty() throws SQLException {
    execute("truncate users, allowed_accounts cascade");
  }

  @Test
  void printsTheLinkOnceAndExitsWithoutServing(CapturedOutput output) throws SQLException {
    var exit = launch(url, ORIGIN + "/", "invite", "Sam@Example.com");

    assertThat(exit).isZero();
    var link = LINK.matcher(output.getOut());
    assertThat(link.find()).isTrue();
    // Once in everything the process wrote: the link is printed, and never logged.
    assertThat(output.getAll()).containsOnlyOnce(link.group(1));
    assertThat(output.getAll()).doesNotContain("Tomcat started");
    assertThat(queryOne("select email from allowed_accounts")).isEqualTo("sam@example.com");
  }

  @Test
  void refusesAnAddressThatHasAnAccount(CapturedOutput output) throws SQLException {
    execute(
        "insert into users (id, email, password_hash, display_name, created_at)"
            + " values (gen_random_uuid(), 'sam@example.com', 'none', 'Sam', now())");

    var exit = launch(url, ORIGIN, "invite", "sam@example.com");

    assertThat(exit).isEqualTo(1);
    assertThat(output.getErr()).contains("already has an account");
    assertThat(output.getOut()).doesNotContain("#invite=");
    assertThat(queryOne("select count(*) from allowed_accounts")).isEqualTo("0");
  }

  @Test
  void refusesABadAddressAndAMissingWebAddress(CapturedOutput output) throws SQLException {
    assertThat(launch(url, ORIGIN, "invite", "nobody")).isEqualTo(1);
    assertThat(output.getErr()).contains("Enter a valid email address");

    assertThat(launch(url, "", "invite", "sam@example.com")).isEqualTo(1);
    assertThat(output.getErr()).contains("app.web-origin");

    assertThat(queryOne("select count(*) from allowed_accounts")).isEqualTo("0");
  }

  @Test
  void needsExactlyOneAddress() {
    assertThat(InviteCommand.launch(GetShitDoneApplication.class, new String[] {"invite"}))
        .isEqualTo(2);
  }

  @Test
  void leavesAnOutOfDateDatabaseAlone(CapturedOutput output) throws SQLException {
    var empty = createDatabase("invite_command_unmigrated");

    var exit = launch(empty, ORIGIN, "invite", "sam@example.com");

    assertThat(exit).isNotZero();
    assertThat(output.getOut()).doesNotContain("#invite=");
    try (var connection = DriverManager.getConnection(empty, user(), password());
        var tables = connection.getMetaData().getTables(null, "public", "%", null)) {
      assertThat(tables.next()).as("Flyway did not run").isFalse();
    }
  }

  @Test
  void isRecognizedAfterTheProfileThatMavenPutsFirst() {
    var fromMaven = new String[] {"--spring.profiles.active=local", "invite", "sam@example.com"};

    assertThat(InviteCommand.isRequested(fromMaven)).isTrue();
    assertThat(InviteCommand.isRequested(new String[] {"--server.port=0"})).isFalse();
    assertThat(InviteCommand.isRequested(new String[0])).isFalse();
  }

  private static int launch(String database, String webOrigin, String... command) {
    var arguments = new ArrayList<>(List.of(command));
    arguments.add("--spring.datasource.url=" + database);
    arguments.add("--spring.datasource.username=" + user());
    arguments.add("--spring.datasource.password=" + password());
    arguments.add("--app.web-origin=" + webOrigin);
    // Back to the usual level, so that later tests still see request logs.
    arguments.add("--logging.level.root=info");
    return InviteCommand.launch(GetShitDoneApplication.class, arguments.toArray(String[]::new));
  }

  private static String createDatabase(String name) throws SQLException {
    var container = Database.container();
    try (var connection = DriverManager.getConnection(container.getJdbcUrl(), user(), password());
        var statement = connection.createStatement()) {
      statement.execute("create database " + name);
    }
    return container.getJdbcUrl().replace("/" + container.getDatabaseName(), "/" + name);
  }

  private static String user() {
    return Database.container().getUsername();
  }

  private static String password() {
    return Database.container().getPassword();
  }

  private static void execute(String sql) throws SQLException {
    try (var connection = DriverManager.getConnection(url, user(), password());
        var statement = connection.createStatement()) {
      statement.execute(sql);
    }
  }

  private static String queryOne(String sql) throws SQLException {
    try (var connection = DriverManager.getConnection(url, user(), password());
        var statement = connection.createStatement();
        var result = statement.executeQuery(sql)) {
      assertThat(result.next()).isTrue();
      return result.getString(1);
    }
  }
}
