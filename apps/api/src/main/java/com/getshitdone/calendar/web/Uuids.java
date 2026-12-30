package com.getshitdone.calendar.web;

import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/** Ids that arrive as text. */
final class Uuids {

  /** UUID.fromString also accepts shorter text, such as 1-1-1-1-1. */
  private static final Pattern SHAPE =
      Pattern.compile("[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}");

  private Uuids() {}

  /** Anything else is a request that cannot be read. */
  static UUID parse(String text) {
    if (text == null || !SHAPE.matcher(text).matches()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    }
    return UUID.fromString(text);
  }
}
