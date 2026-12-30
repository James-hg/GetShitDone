package com.getshitdone.calendar.web;

import com.getshitdone.calendar.application.ListOccurrencesService;
import com.getshitdone.shared.OwnerId;
import com.getshitdone.shared.web.CurrentOwner;
import java.util.List;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
class OccurrenceController {

  private final ListOccurrencesService service;

  OccurrenceController(ListOccurrencesService service) {
    this.service = service;
  }

  @GetMapping(path = "/api/v1/occurrences", produces = MediaType.APPLICATION_JSON_VALUE)
  List<OccurrenceResponse> list(
      @CurrentOwner OwnerId owner,
      @RequestParam("from") String from,
      @RequestParam("to") String to,
      @RequestParam("zone") String zone) {
    return service.list(owner, IsoDate.parse(from), IsoDate.parse(to), zone).stream()
        .map(OccurrenceResponse::of)
        .toList();
  }
}
