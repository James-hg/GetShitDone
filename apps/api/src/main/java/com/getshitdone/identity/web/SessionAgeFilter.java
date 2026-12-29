package com.getshitdone.identity.web;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import org.springframework.core.annotation.Order;
import org.springframework.session.web.http.SessionRepositoryFilter;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Ends a session 90 days after it was created, however much it is used. Spring Session only limits
 * how long one may go unused. It runs just after Spring Session and before security, so that an old
 * session is gone before anything reads who is logged in.
 */
@Component
@Order(SessionRepositoryFilter.DEFAULT_ORDER + 1)
class SessionAgeFilter extends OncePerRequestFilter {

  private static final Duration MAX_AGE = Duration.ofDays(90);

  private final Clock clock;

  SessionAgeFilter(Clock clock) {
    this.clock = clock;
  }

  @Override
  protected void doFilterInternal(
      HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    var session = request.getSession(false);
    if (session != null) {
      var ends = Instant.ofEpochMilli(session.getCreationTime()).plus(MAX_AGE);
      if (!ends.isAfter(clock.instant())) {
        session.invalidate();
      }
    }
    chain.doFilter(request, response);
  }
}
