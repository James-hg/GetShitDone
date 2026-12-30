package com.getshitdone.calendar.web;

import com.getshitdone.calendar.application.UndoService;
import com.getshitdone.shared.OwnerId;
import com.getshitdone.shared.web.CurrentOwner;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
class UndoController {

  private final UndoService service;

  UndoController(UndoService service) {
    this.service = service;
  }

  @PostMapping(path = "/api/v1/undo", consumes = MediaType.APPLICATION_JSON_VALUE)
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void undo(@CurrentOwner OwnerId owner, @RequestBody UndoRequest body) {
    service.undo(owner, Uuids.parse(body.token()));
  }
}
