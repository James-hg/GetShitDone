package com.getshitdone.calendar.web;

import com.getshitdone.calendar.application.ListOccurrencesService;
import com.getshitdone.shared.OwnerId;
import com.getshitdone.shared.web.CurrentOwner;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
class OccurrenceController {

  /** A year of four digits. Java also reads longer ones, which overflow when days are added. */
  private static final Pattern DATE_SHAPE = Pattern.compile("\\d{4}-\\d{2}-\\d{2}");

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
    return service.list(owner, date(from), date(to), zone).stream()
        .map(OccurrenceResponse::of)
        .toList();
  }

  private static LocalDate date(String text) {
    if (!DATE_SHAPE.matcher(text).matches()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    }
    try {
      return LocalDate.parse(text);
    } catch (DateTimeParseException e) {
      // Without the cause, which quotes the text.
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    }
  }
}
