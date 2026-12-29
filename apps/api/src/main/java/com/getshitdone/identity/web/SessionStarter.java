package com.getshitdone.identity.web;

import com.getshitdone.shared.OwnerId;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.List;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.stereotype.Component;

/** Logs a person in, once their password has been checked. */
@Component
class SessionStarter {

  private final SecurityContextRepository contexts = new HttpSessionSecurityContextRepository();
  private final CsrfTokenRepository csrfTokens;

  SessionStarter(CsrfTokenRepository csrfTokens) {
    this.csrfTokens = csrfTokens;
  }

  void start(OwnerId owner, HttpServletRequest request, HttpServletResponse response) {
    // Never reuse a session that came with the request: someone else may have planted its id. A new
    // one, rather than a new id on the old one, also starts the 90 days again.
    var previous = request.getSession(false);
    if (previous != null) {
      previous.invalidate();
    }

    // The account id as text and nothing else, so that no class of ours is ever stored.
    var authentication =
        UsernamePasswordAuthenticationToken.authenticated(
            owner.value().toString(), null, List.of());
    var context = SecurityContextHolder.createEmptyContext();
    context.setAuthentication(authentication);
    SecurityContextHolder.setContext(context);
    // Without this the response succeeds, but the next request is anonymous.
    contexts.saveContext(context, request, response);

    // A token seen before login must not be good after it.
    csrfTokens.saveToken(csrfTokens.generateToken(request), request, response);
  }
}
