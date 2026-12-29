package com.getshitdone;

import com.getshitdone.shared.web.ApiError;
import com.getshitdone.shared.web.FailureTranslator;
import jakarta.servlet.DispatcherType;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication.Type;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.firewall.RequestRejectedHandler;

/**
 * Who may call what. Everything needs a login unless it is listed here, so an endpoint that someone
 * forgets to think about is closed.
 */
@Configuration(proxyBeanMethods = false)
class SecurityConfiguration {

  /** A bean, because login also uses it, to replace the token. */
  @Bean
  CookieCsrfTokenRepository csrfTokenRepository(
      @Value("${app.csrf-cookie.name}") String csrfCookieName,
      @Value("${app.csrf-cookie.secure}") boolean csrfCookieSecure) {
    // Readable by our own script, which copies the value into the X-XSRF-TOKEN header.
    var csrfTokens = CookieCsrfTokenRepository.withHttpOnlyFalse();
    csrfTokens.setCookieName(csrfCookieName);
    csrfTokens.setCookiePath("/");
    csrfTokens.setCookieCustomizer(cookie -> cookie.secure(csrfCookieSecure).sameSite("Lax"));
    return csrfTokens;
  }

  @Bean
  @ConditionalOnWebApplication(type = Type.SERVLET)
  SecurityFilterChain securityFilterChain(
      HttpSecurity http, FailureTranslator failures, CookieCsrfTokenRepository csrfTokens)
      throws Exception {
    return http.authorizeHttpRequests(requests ->
            requests
                // The server's own forward to /error, after a request has already failed.
                .dispatcherTypeMatchers(DispatcherType.ERROR)
                .permitAll()
                .requestMatchers(HttpMethod.GET, "/actuator/health")
                .permitAll()
                .requestMatchers(HttpMethod.POST, "/api/v1/auth/register", "/api/v1/auth/login")
                .permitAll()
                .anyRequest()
                .authenticated())
        // spa() first: it sets a repository of its own, which the next line replaces.
        .csrf(csrf -> csrf.spa().csrfTokenRepository(csrfTokens))
        .exceptionHandling(handling ->
            handling
                .authenticationEntryPoint((request, response, e) ->
                    failures.write(request, response, ApiError.UNAUTHENTICATED))
                // CSRF is the only reason this API refuses someone who is logged in.
                .accessDeniedHandler((request, response, e) ->
                    failures.write(request, response, ApiError.CSRF_INVALID)))
        // Saving refused requests would create a session for each one.
        .requestCache(AbstractHttpConfigurer::disable)
        // On by default, and it would answer POST /logout without a login.
        .logout(AbstractHttpConfigurer::disable)
        .build();
  }

  /** The firewall refuses odd URLs before the chain above runs. */
  @Bean
  @ConditionalOnWebApplication(type = Type.SERVLET)
  RequestRejectedHandler requestRejectedHandler(FailureTranslator failures) {
    return (request, response, e) -> failures.write(request, response, ApiError.MALFORMED_REQUEST);
  }
}
