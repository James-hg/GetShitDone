package com.getshitdone;

import static org.assertj.core.api.Assertions.assertThat;

import com.getshitdone.support.Browser;
import com.getshitdone.support.Database;
import com.getshitdone.support.Http;
import java.sql.Connection;
import java.sql.DriverManager;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.boot.SpringApplication;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

/** What a migration does to data that is already there. */
class UpgradeTest {

  private static final String SCHOOL = "00000000-0000-0000-0000-00000000000c";
  private static final String LECTURE = "00000000-0000-0000-0000-00000000000a";
  private static final String LAB = "00000000-0000-0000-0000-00000000000b";
  private static final String NIGHT = "00000000-0000-0000-0000-00000000000d";
  private static final String LECTURE_KEY = "00000000-0000-0000-0000-0000000000a1";
  private static final String LAB_KEY = "00000000-0000-0000-0000-0000000000b1";
  private static final String UNDO_TOKEN = "00000000-0000-0000-0000-0000000000e1";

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

  /**
   * CAL-09A case 12. A database is filled as V009 left it, and the application is started on it,
   * which runs V010. The digests are the ones that the code computed before V010, for {@code
   * event()} and for the lab below.
   */
  @Test
  void everythingSavedByV009StillWorks() throws Exception {
    var database = Database.container();
    var url = database.getJdbcUrl().replace("/" + database.getDatabaseName(), "/upgrade_from_v009");
    try (var admin = connect(database.getJdbcUrl());
        var statement = admin.createStatement()) {
      statement.execute("create database upgrade_from_v009");
    }
    try {
      fillAsV009Did(url);
      try (var app =
          SpringApplication.run(
              GetShitDoneApplication.class,
              "--server.port=0",
              "--spring.datasource.url=" + url,
              "--spring.datasource.username=" + database.getUsername(),
              "--spring.datasource.password=" + database.getPassword())) {
        check(app);
      }
    } finally {
      try (var admin = connect(database.getJdbcUrl());
          var statement = admin.createStatement()) {
        statement.execute("drop database upgrade_from_v009 with (force)");
      }
    }
  }

  private static void check(ConfigurableApplicationContext app) {
    var jdbc = app.getBean(JdbcClient.class);
    // A record from before the upgrade lacks a column that rows now need.
    assertThat(jdbc.sql("select count(*) from undo_records").query(Long.class).single()).isZero();
    var port = app.getEnvironment().getRequiredProperty("local.server.port", Integer.class);
    var sam = new Browser(new Http(port, "__Host-csrf"));
    assertThat(sam.logIn("sam@example.com", "seven quiet otters").status()).isEqualTo(200);

    var lecture = asSavedByV009(LECTURE, "Java lecture", "2027-01-04", "09:00", "11:00", 0);
    lecture.put("categoryId", SCHOOL);
    lecture.put("countsTowardWorkload", true);
    var lab = asSavedByV009(LAB, "Java lab", "2027-01-05", "09:00", "11:00", 3);
    lab.put("blocksAvailability", false);
    lab.put("description", "Bring the slides");
    lab.put("location", "Room 1");
    // The second 01:30 of the night the clocks go back.
    var night = asSavedByV009(NIGHT, "Night shift", "2027-11-07", "01:30", "02:00", 1);
    night.put("timezone", "America/Toronto");
    night.put("startAt", "2027-11-07T01:30:00-05:00");
    night.put("endAt", "2027-11-07T02:00:00-05:00");
    for (var expected : List.of(lecture, lab, night)) {
      var reply = sam.get(ItemTest.ITEMS + "/" + expected.get("id"));
      assertThat(reply.status()).isEqualTo(200);
      assertThat(reply.<Map<String, Object>>read("$")).isEqualTo(expected);
    }
    assertThat(sam.get(ItemTest.CATEGORIES).body()).contains(SCHOOL, "School");

    var labAsSent = ItemTest.between("America/Vancouver", "2027-01-05T09:00", "2027-01-05T11:00");
    labAsSent.put("title", "Java lab");
    labAsSent.put("blocksAvailability", false);
    labAsSent.put("description", "Bring the slides");
    labAsSent.put("location", "Room 1");
    var again = ItemTest.save(sam, UUID.fromString(LECTURE_KEY), ItemTest.event());
    assertThat(again.status()).isEqualTo(201);
    assertThat(again.<String>read("$.id")).isEqualTo(LECTURE);
    var labAgain = ItemTest.save(sam, UUID.fromString(LAB_KEY), labAsSent);
    assertThat(labAgain.status()).isEqualTo(201);
    assertThat(labAgain.<String>read("$.id")).isEqualTo(LAB);
    assertThat(jdbc.sql("select count(*) from calendar_items").query(Long.class).single())
        .isEqualTo(3);

    var undo = sam.post("/api/v1/undo", "{\"token\":\"" + UNDO_TOKEN + "\"}");
    IntegrationTest.assertProblem(undo, 409, "UNDO_UNAVAILABLE");
  }

  private static Map<String, Object> asSavedByV009(
      String id, String title, String date, String start, String end, int version) {
    var item = new HashMap<String, Object>();
    item.put("id", id);
    item.put("type", "EVENT");
    item.put("title", title);
    item.put("allDay", false);
    item.put("startDate", null);
    item.put("endDate", null);
    item.put("timezone", "America/Vancouver");
    item.put("startLocal", date + "T" + start);
    item.put("endLocal", date + "T" + end);
    item.put("startAt", date + "T" + start + ":00-07:00");
    item.put("endAt", date + "T" + end + ":00-07:00");
    item.put("categoryId", null);
    item.put("countsTowardWorkload", false);
    item.put("blocksAvailability", true);
    item.put("description", null);
    item.put("location", null);
    item.put("version", version);
    return item;
  }

  private static void fillAsV009Did(String url) throws Exception {
    var database = Database.container();
    Flyway.configure()
        .dataSource(url, database.getUsername(), database.getPassword())
        .target("9")
        .load()
        .migrate();
    var owner = "'00000000-0000-0000-0000-000000000001'";
    var items =
        "insert into calendar_items (id, owner_id, type, title, start_local, timezone,"
            + " start_offset_seconds, duration_minutes, category_id, counts_toward_workload,"
            + " version, created_at, description, location, blocks_availability) values ";
    try (var connection = connect(url);
        var statement = connection.createStatement()) {
      statement.execute(
          "insert into users values ("
              + owner
              + ", 'sam@example.com', '{bcrypt}"
              + new BCryptPasswordEncoder().encode("seven quiet otters")
              + "', 'Sam', now())");
      statement.execute(
          "insert into categories values ('%s', %s, 'School', '#2563eb', true, now())"
              .formatted(SCHOOL, owner));
      statement.execute(
          items
              + "('%s', %s, 'EVENT', 'Java lecture', '2027-01-04 09:00', 'America/Vancouver',"
                  .formatted(LECTURE, owner)
              + " -25200, 120, '%s', true, 0, now(), null, null, true),".formatted(SCHOOL)
              + "('%s', %s, 'EVENT', 'Java lab', '2027-01-05 09:00', 'America/Vancouver',"
                  .formatted(LAB, owner)
              + " -25200, 120, null, false, 3, now(), 'Bring the slides', 'Room 1', false),"
              + "('%s', %s, 'EVENT', 'Night shift', '2027-11-07 01:30', 'America/Toronto',"
                  .formatted(NIGHT, owner)
              + " -18000, 30, null, false, 1, now(), null, null, true)");
      var keys = "insert into item_requests values (%s, '%s', decode('%s', 'hex'), '%s', now())";
      statement.execute(
          keys.formatted(
              owner,
              LECTURE_KEY,
              "00f5c111a69acc47f767cdd3633a87ee469e0bd628d78035aec6c477665ed02a",
              LECTURE));
      statement.execute(
          keys.formatted(
              owner,
              LAB_KEY,
              "0663d528f6567a196cc84667ec6b330242804bc8c5a28ad3d636fd00d65f8a79",
              LAB));
      statement.execute(
          ("insert into undo_records select '%s', owner_id, id,"
                  + " jsonb_build_object('items', jsonb_build_array(to_jsonb(i)),"
                  + " 'category', null), jsonb_build_object(id::text, version), false, now()"
                  + " from calendar_items i where id = '%s'")
              .formatted(UNDO_TOKEN, LECTURE));
    }
  }

  private static Connection connect(String url) throws Exception {
    var database = Database.container();
    return DriverManager.getConnection(url, database.getUsername(), database.getPassword());
  }
}
