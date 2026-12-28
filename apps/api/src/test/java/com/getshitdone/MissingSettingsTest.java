package com.getshitdone;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.core.env.StandardEnvironment;

/** A deployment that forgets a setting must fail, not run with development values. */
class MissingSettingsTest {

  @Test
  void withoutTheLocalProfileAMissingDatabaseStopsStartup() {
    // Without the machine's own variables, one of which could name a real database.
    var environment = new StandardEnvironment();
    environment
        .getPropertySources()
        .remove(StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME);
    var application =
        new SpringApplicationBuilder(GetShitDoneApplication.class)
            .environment(environment)
            .web(WebApplicationType.NONE);

    assertThatThrownBy(application::run)
        .rootCause()
        .hasMessageContaining("Failed to determine a suitable driver class");
  }
}
