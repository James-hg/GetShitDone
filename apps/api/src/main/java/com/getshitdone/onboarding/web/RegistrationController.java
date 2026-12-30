package com.getshitdone.onboarding.web;

import com.getshitdone.onboarding.application.RegisterAccountService;
import com.getshitdone.onboarding.application.RegisterCommand;
import java.net.URI;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
class RegistrationController {

  private final RegisterAccountService service;

  RegistrationController(RegisterAccountService service) {
    this.service = service;
  }

  // "produces" makes an unsupported Accept header fail before the account is created, not after.
  @PostMapping(
      path = "/api/v1/auth/register",
      consumes = MediaType.APPLICATION_JSON_VALUE,
      produces = MediaType.APPLICATION_JSON_VALUE)
  ResponseEntity<AccountResponse> register(@RequestBody RegisterRequest request) {
    var account =
        service.register(
            new RegisterCommand(
                request.email(),
                request.invitationToken(),
                request.password(),
                request.displayName(),
                request.timezone()));
    return ResponseEntity.created(URI.create("/api/v1/me"))
        .body(new AccountResponse(account.id().value(), account.email(), account.displayName()));
  }
}
