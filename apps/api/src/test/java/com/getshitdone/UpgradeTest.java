package com.getshitdone;

import static org.assertj.core.api.Assertions.assertThat;

import com.getshitdone.support.Database;
import java.sql.DriverManager;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;

/** What a migration does to data that is already there. */
class UpgradeTest {

  @Test
  void eventsSavedBeforeBlockAvailability() throws Exception {
    var database = Database.container();
    var flyway =
        Flyway.configure()
            .dataSource(database.getJdbcUrl(), database.getUsername(), database.getPassword())
            .schemas("upgrade_test")
            .cleanDisabled(false);
    try (var connection =
        DriverManager.getConnection(
            database.getJdbcUrl(), database.getUsername(), database.getPassword())) {
      flyway.target("8").load().migrate();
      try (var statement = connection.createStatement()) {
        statement.execute("set search_path to upgrade_test");
        statement.execute(
            "insert into users values ('00000000-0000-0000-0000-000000000001',"
                + " 'sam@example.com', 'x', 'Sam', now())");
        statement.execute(
            "insert into calendar_items values ('00000000-0000-0000-0000-000000000002',"
                + " '00000000-0000-0000-0000-000000000001', 'EVENT', 'Java lecture',"
                + " '2027-01-04 09:00', 'America/Vancouver', -25200, 120, null, false, 0, now())");

        flyway.target("latest").load().migrate();

        var rows =
            statement.executeQuery(
                "select blocks_availability, description, location from calendar_items");
        assertThat(rows.next()).isTrue();
        assertThat(rows.getBoolean(1)).isTrue();
        assertThat(rows.getString(2)).isNull();
        assertThat(rows.getString(3)).isNull();
      }
    } finally {
      flyway.load().clean();
    }
  }
}
