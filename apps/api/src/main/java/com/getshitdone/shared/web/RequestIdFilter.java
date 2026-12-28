package com.getshitdone.shared.web;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.UUID;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Gives every request an id, in the log context and in the {@code X-Request-Id} header. It runs
 * before everything else, security included, so it also catches what a later filter throws.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
class RequestIdFilter extends OncePerRequestFilter {

  private final FailureTranslator failures;

  RequestIdFilter(FailureTranslator failures) {
    this.failures = failures;
  }

  @Override
  protected void doFilterInternal(
      HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws IOException {
    // Made by the server, never taken from the caller. An error page keeps the request's first id.
    var id =
        request.getAttribute(FailureTranslator.REQUEST_ID) instanceof String existing
            ? existing
            : UUID.randomUUID().toString();
    request.setAttribute(FailureTranslator.REQUEST_ID, id);
    response.setHeader("X-Request-Id", id);
    MDC.put(FailureTranslator.REQUEST_ID, id);
    try {
      chain.doFilter(request, response);
    } catch (ServletException | IOException | RuntimeException e) {
      failures.unexpected(e, request, response);
    } finally {
      MDC.remove(FailureTranslator.REQUEST_ID);
    }
  }

  @Override
  protected boolean shouldNotFilterErrorDispatch() {
    return false;
  }
}
