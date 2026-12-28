package com.getshitdone;

import static com.getshitdone.support.TestOnlyBeans.INTERNAL_DETAIL;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import com.jayway.jsonpath.JsonPath;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.test.web.servlet.MockMvc;

/** Acceptance cases 12 and 13. */
@ExtendWith(OutputCaptureExtension.class)
class ErrorFormatTest extends IntegrationTest {

  @Autowired private MockMvc mvc;

  /** Acceptance 12. */
  @Test
  void unreadableJsonIsAMalformedRequest() {
    for (var body : List.of("{", "[]", "null", "", "{\"email\": {}}", "{} trailing")) {
      var reply = http.post(REGISTER, body);

      assertProblem(reply, 400, "MALFORMED_REQUEST");
      assertOnlyTheContractsFields(reply.body());
      assertThat(reply.body()).doesNotContain("jackson", "Exception", "line:");
    }
  }

  /** Acceptance 12. */
  @Test
  void unexpectedExceptionShowsNothingOfItself() throws Exception {
    var response =
        mvc.perform(get("/api/v1/test-only/failure").with(user("sam"))).andReturn().getResponse();

    assertThat(response.getStatus()).isEqualTo(500);
    assertThat(response.getContentType()).isEqualTo("application/problem+json");
    var body = response.getContentAsString();
    assertThat(JsonPath.<String>read(body, "$.code")).isEqualTo("INTERNAL");
    assertOnlyTheContractsFields(body);
    assertThat(body).doesNotContain(INTERNAL_DETAIL, "IllegalState");
  }

  @Test
  void failuresOutsideSpringMvcHaveTheSameFormat() {
    for (var how : List.of("throw", "send-error")) {
      var reply = http.send("GET", "/actuator/health", Map.of("X-Test-Fail", how), null);

      assertProblem(reply, 500, "INTERNAL");
      assertOnlyTheContractsFields(reply.body());
      assertThat(reply.body()).doesNotContain(INTERNAL_DETAIL);
    }
  }

  @Test
  void urlThatTheFirewallRefusesHasTheSameFormat() {
    assertProblem(http.get("/api/v1/me;x=1"), 400, "MALFORMED_REQUEST");
  }

  /** Acceptance 13. */
  @Test
  void requestIdInTheBodyMatchesTheHeaderAndTheLog(CapturedOutput output) throws Exception {
    var replies =
        List.of(
            http.get("/api/v1/me"),
            http.send("POST", REGISTER, Map.of(), "{}"),
            http.post(REGISTER, "{"),
            http.post(REGISTER, "{}"),
            http.register(EMAIL, "never-issued", PASSWORD, "Sam"),
            http.get("/api/v1/me;x=1"),
            http.send("GET", "/actuator/health", Map.of("X-Test-Fail", "throw"), null),
            http.send("GET", "/actuator/health", Map.of("X-Test-Fail", "send-error"), null));

    for (var reply : replies) {
      var id = reply.header("X-Request-Id");
      assertThat(reply.<String>read("$.requestId")).isEqualTo(id);
      assertThat(output.getAll().lines())
          .anyMatch(
              line -> line.contains("[requestId=" + id + "]") && line.contains("Request failed: "));
    }
    assertThat(replies).extracting(r -> r.header("X-Request-Id")).doesNotHaveDuplicates();

    var behindLogin =
        mvc.perform(get("/api/v1/test-only/failure").with(user("sam"))).andReturn().getResponse();
    var id = behindLogin.getHeader("X-Request-Id");
    assertThat(JsonPath.<String>read(behindLogin.getContentAsString(), "$.requestId"))
        .isEqualTo(id);
    // The stack trace is logged under the same id.
    assertThat(output.getAll().lines())
        .anyMatch(
            line -> line.contains("[requestId=" + id + "]") && line.contains("Unexpected failure"));
  }

  @Test
  void requestIdIsNeverTakenFromTheCaller() {
    var reply = http.send("GET", "/api/v1/me", Map.of("X-Request-Id", "chosen-by-caller"), null);

    assertThat(reply.header("X-Request-Id")).isNotEqualTo("chosen-by-caller");
  }

  private static void assertOnlyTheContractsFields(String body) {
    assertThat(JsonPath.<Map<String, Object>>read(body, "$"))
        .containsOnlyKeys("status", "code", "title", "fieldErrors", "requestId");
  }
}
