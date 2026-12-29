package com.getshitdone.support;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.core.Ordered;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.filter.OncePerRequestFilter;

/** Things that must go wrong on demand. */
@TestConfiguration(proxyBeanMethods = false)
public class TestOnlyBeans {

  public static final String INTERNAL_DETAIL = "detail-nobody-outside-should-see";

  /** Endpoints that no access rule names. Importing the outer class registers it. */
  @RestController
  static class TestOnlyController {

    @GetMapping("/api/v1/test-only")
    String forgotten() {
      return "reached";
    }

    @GetMapping("/api/v1/test-only/failure")
    String failure() {
      throw new IllegalStateException(INTERNAL_DETAIL);
    }
  }

  /** Takes the place of the application's clock. */
  @Bean
  @Primary
  MutableClock testClock() {
    return new MutableClock();
  }

  /** Fails outside Spring MVC, before security runs, when a request asks for it. */
  @Bean
  FilterRegistrationBean<OncePerRequestFilter> failingFilter() {
    var filter =
        new OncePerRequestFilter() {
          @Override
          protected void doFilterInternal(
              HttpServletRequest request, HttpServletResponse response, FilterChain chain)
              throws ServletException, IOException {
            var how = request.getHeader("X-Test-Fail");
            if ("throw".equals(how)) {
              throw new IllegalStateException(INTERNAL_DETAIL);
            }
            if ("send-error".equals(how)) {
              response.sendError(503, INTERNAL_DETAIL);
              return;
            }
            chain.doFilter(request, response);
          }
        };
    var registration = new FilterRegistrationBean<OncePerRequestFilter>(filter);
    registration.setOrder(Ordered.HIGHEST_PRECEDENCE + 1);
    return registration;
  }
}
