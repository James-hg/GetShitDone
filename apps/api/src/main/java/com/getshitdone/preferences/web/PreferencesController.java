package com.getshitdone.preferences.web;

import com.getshitdone.preferences.application.PreferencesService;
import com.getshitdone.shared.OwnerId;
import com.getshitdone.shared.web.CurrentOwner;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
class PreferencesController {

  private final PreferencesService service;

  PreferencesController(PreferencesService service) {
    this.service = service;
  }

  @GetMapping(path = "/api/v1/preferences", produces = MediaType.APPLICATION_JSON_VALUE)
  PreferencesResponse get(@CurrentOwner OwnerId owner) {
    return new PreferencesResponse(service.get(owner));
  }

  // "produces" makes an unsupported Accept header fail before anything is saved, not after.
  @PatchMapping(
      path = "/api/v1/preferences",
      consumes = MediaType.APPLICATION_JSON_VALUE,
      produces = MediaType.APPLICATION_JSON_VALUE)
  PreferencesResponse change(
      @CurrentOwner OwnerId owner, @RequestBody PreferencesChangeRequest body) {
    return new PreferencesResponse(service.changeZone(owner, body.timezone()));
  }
}
