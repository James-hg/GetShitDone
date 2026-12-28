package com.getshitdone.shared.web;

import jakarta.servlet.RequestDispatcher;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.boot.webmvc.error.ErrorController;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Where the server sends a request that something gave up on with {@code sendError}. It replaces
 * Spring Boot's page, which has a format of its own.
 */
@RestController
class ErrorPageController implements ErrorController {

  private final FailureTranslator failures;

  ErrorPageController(FailureTranslator failures) {
    this.failures = failures;
  }

  @RequestMapping("/error")
  void error(HttpServletRequest request, HttpServletResponse response) throws IOException {
    // There is no status when somebody simply asks for /error.
    var status = request.getAttribute(RequestDispatcher.ERROR_STATUS_CODE);
    failures.write(
        request,
        response,
        status instanceof Integer code ? FailureTranslator.forStatus(code) : ApiError.NOT_FOUND);
  }
}
