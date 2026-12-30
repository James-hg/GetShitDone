package com.getshitdone.calendar.web;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/** A date as the contract writes it. Anything else is 400. */
final class IsoDate {

  /** A year of four digits. Java also reads longer ones, which overflow when days are added. */
  private static final Pattern SHAPE = Pattern.compile("\\d{4}-\\d{2}-\\d{2}");

  private IsoDate() {}

  static LocalDate parse(String text) {
    if (!SHAPE.matcher(text).matches()) {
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
