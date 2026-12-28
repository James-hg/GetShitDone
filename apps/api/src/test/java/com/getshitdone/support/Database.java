package com.getshitdone.support;

import org.springframework.test.context.DynamicPropertyRegistry;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** One PostgreSQL for the tests that share it, the same image as compose.yaml. Needs Docker. */
public final class Database {

  private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18");

  static {
    // Testcontainers removes it when the JVM exits.
    POSTGRES.start();
  }

  private Database() {}

  public static void register(DynamicPropertyRegistry properties) {
    properties.add("spring.datasource.url", POSTGRES::getJdbcUrl);
    properties.add("spring.datasource.username", POSTGRES::getUsername);
    properties.add("spring.datasource.password", POSTGRES::getPassword);
  }

  public static PostgreSQLContainer container() {
    return POSTGRES;
  }
}
