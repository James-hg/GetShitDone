package com.getshitdone.identity.web;

import com.getshitdone.identity.application.CurrentAccountService;
import com.getshitdone.identity.application.SignInService;
import com.getshitdone.identity.domain.EmailAddress;
import com.getshitdone.shared.Failure;
import com.getshitdone.shared.OwnerId;
import com.getshitdone.shared.web.CurrentOwner;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Login, logout and who is logged in. */
@RestController
class SessionController {

  private final SignInService signIn;
  private final CurrentAccountService accounts;
  private final SessionStarter sessions;

  SessionController(SignInService signIn, CurrentAccountService accounts, SessionStarter sessions) {
    this.signIn = signIn;
    this.accounts = accounts;
    this.sessions = sessions;
  }

  // "produces" makes an unsupported Accept header fail before a session is started, not after.
  @PostMapping(
      path = "/api/v1/auth/login",
      consumes = MediaType.APPLICATION_JSON_VALUE,
      produces = MediaType.APPLICATION_JSON_VALUE)
  AccountResponse login(
      @RequestBody LoginRequest body, HttpServletRequest request, HttpServletResponse response) {
    var account = signIn.signIn(address(body.email()), body.password());
    sessions.start(account.id(), request, response);
    return AccountResponse.of(account);
  }

  @PostMapping("/api/v1/auth/logout")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void logout(HttpServletRequest request) {
    // Deletes the stored session. Spring Session then tells the browser to drop its cookie. Spring
    // Security's logout handler is not used, because it writes the session id to the debug log.
    var session = request.getSession(false);
    if (session != null) {
      session.invalidate();
    }
    SecurityContextHolder.clearContext();
  }

  @GetMapping(path = "/api/v1/me", produces = MediaType.APPLICATION_JSON_VALUE)
  AccountResponse me(@CurrentOwner OwnerId owner) {
    return AccountResponse.of(accounts.get(owner));
  }

  /** A badly formed address has no account, so it gets the same answer as any other. */
  private static EmailAddress address(String raw) {
    try {
      return EmailAddress.of(raw);
    } catch (Failure failure) {
      throw SignInService.badCredentials();
    }
  }
}
