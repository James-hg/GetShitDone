package com.getshitdone;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.getshitdone.support.Http;
import jakarta.servlet.http.Cookie;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.web.servlet.MockMvc;

/** Acceptance cases 9, 10, 11 and 15, and the rest of "closed by default". */
class SecurityTest extends IntegrationTest {

  @Autowired private MockMvc mvc;
  @Autowired private ApplicationContext context;

  /** Acceptance 9. */
  @Test
  void changeWithoutTheCsrfHeaderIsRefused() {
    var body = Http.registration(EMAIL, invite(EMAIL), PASSWORD, "Sam");
    var valid = http.csrfHeaders();
    var json = Map.entry("Content-Type", "application/json");

    var nothing = Map.ofEntries(json);
    var cookieOnly = Map.ofEntries(json, Map.entry("Cookie", valid.get("Cookie")));
    var headerOnly = Map.ofEntries(json, Map.entry("X-XSRF-TOKEN", valid.get("X-XSRF-TOKEN")));
    var mismatch =
        Map.ofEntries(
            json, Map.entry("Cookie", valid.get("Cookie")), Map.entry("X-XSRF-TOKEN", "guess"));

    for (var headers : List.of(nothing, cookieOnly, headerOnly, mismatch)) {
      assertProblem(http.send("POST", REGISTER, headers, body), 403, "CSRF_INVALID");
    }
    assertThat(count("users")).isZero();
    assertThat(invitationIsUnused(EMAIL)).isTrue();
  }

  /** Acceptance 10. */
  @Test
  void anonymousRequestIsRefusedAndGivenTheCsrfCookie() {
    var reply = http.get("/api/v1/me");

    assertProblem(reply, 401, "UNAUTHENTICATED");
    assertThat(reply.<String>read("$.title")).isEqualTo("Log in to continue");
    assertThat(reply.cookies()).singleElement().asString().startsWith("__Host-csrf=");
  }

  /** Acceptance 11, and the other paths that must not have been opened by accident. */
  @ParameterizedTest
  @CsvSource({
    "GET, /api/v1/test-only",
    "GET, /api/v1/nothing-here",
    "GET, /api/v1/auth/register",
    "GET, /api/v1/auth/login",
    "PUT, /api/v1/auth/login",
    "GET, /api/v1/auth/logout",
    "POST, /api/v1/auth/logout",
    "POST, /logout",
    "GET, /login",
    "GET, /error",
    "GET, /actuator",
    "GET, /actuator/env",
    "GET, /actuator/health/liveness",
    "POST, /actuator/health",
    "DELETE, /api/v1/test-only"
  })
  void everythingElseNeedsALogin(String method, String path) {
    var reply = http.send(method, path, http.csrfHeaders(), null);

    assertProblem(reply, 401, "UNAUTHENTICATED");
  }

  @Test
  void healthRegisterAndLoginArePublic() {
    assertThat(http.get("/actuator/health").status()).isEqualTo(200);
    assertProblem(http.post(REGISTER, "{}"), 422, "INVALID_FIELDS");
    assertProblem(http.post(LOGIN, "{}"), 401, "BAD_CREDENTIALS");
  }

  @Test
  void noRequestStartsASession() {
    var token = invite(EMAIL);
    var replies =
        List.of(
            http.get("/api/v1/me"),
            http.get("/api/v1/test-only"),
            http.get("/actuator/health"),
            http.post("/logout", null),
            http.register(EMAIL, token, PASSWORD, "Sam"));

    replies.forEach(reply ->
        assertThat(reply.cookies())
            .noneMatch(c -> c.startsWith("JSESSIONID") || c.startsWith("__Host-session")));
    assertThat(count("spring_session")).isZero();
  }

  @Test
  void springMakesNoDefaultUser() {
    assertThat(context.getBeansOfType(UserDetailsService.class)).isEmpty();
  }

  /** Acceptance 15. These tests run without the local profile. */
  @Test
  void csrfCookieIsLockedDownWithoutTheLocalProfile() {
    var cookie = http.get("/api/v1/me").cookies().getFirst();

    var attributes = List.of(cookie.split("; "));
    assertThat(attributes.getFirst()).matches("__Host-csrf=[^;]+");
    assertThat(attributes).contains("Secure", "Path=/", "SameSite=Lax");
    assertThat(cookie).doesNotContainIgnoringCase("Domain").doesNotContainIgnoringCase("HttpOnly");
  }

  @Test
  void unknownPathIsNotFoundToSomeoneLoggedIn() throws Exception {
    mvc.perform(get("/api/v1/nothing-here").with(user("sam")))
        .andExpect(status().isNotFound())
        .andExpect(header().string("Content-Type", "application/problem+json"))
        .andExpect(jsonPath("$.code").value("NOT_FOUND"));
  }

  @Test
  void wrongMethodIsNotAllowedToSomeoneLoggedIn() throws Exception {
    mvc.perform(get(REGISTER).with(user("sam")))
        .andExpect(status().isMethodNotAllowed())
        .andExpect(header().string("Allow", "POST"))
        .andExpect(jsonPath("$.code").value("METHOD_NOT_ALLOWED"));
    mvc.perform(
            post("/api/v1/test-only")
                .with(user("sam"))
                .cookie(new Cookie("__Host-csrf", "same"))
                .header("X-XSRF-TOKEN", "same"))
        .andExpect(status().isMethodNotAllowed())
        .andExpect(jsonPath("$.code").value("METHOD_NOT_ALLOWED"));
  }
}
