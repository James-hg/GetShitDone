package com.getshitdone.calendar.web;

import com.getshitdone.calendar.application.CreateItemCommand;
import com.getshitdone.calendar.application.CreateItemCommand.Sent;
import com.getshitdone.calendar.application.CreateItemService;
import com.getshitdone.calendar.application.ReadItemService;
import com.getshitdone.calendar.domain.CalendarItem;
import com.getshitdone.calendar.domain.IdempotencyKey;
import com.getshitdone.shared.OwnerId;
import com.getshitdone.shared.web.CurrentOwner;
import java.net.URI;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
class ItemController {

  private static final String ITEMS = "/api/v1/items";

  /** UUID.fromString also accepts shorter text, such as 1-1-1-1-1. */
  private static final Pattern UUID_SHAPE =
      Pattern.compile("[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}");

  private final CreateItemService creating;
  private final ReadItemService reading;

  ItemController(CreateItemService creating, ReadItemService reading) {
    this.creating = creating;
    this.reading = reading;
  }

  // "produces" makes an unsupported Accept header fail before anything is saved, not after.
  @PostMapping(
      path = ITEMS,
      consumes = MediaType.APPLICATION_JSON_VALUE,
      produces = MediaType.APPLICATION_JSON_VALUE)
  ResponseEntity<ItemResponse> create(
      @CurrentOwner OwnerId owner,
      @RequestHeader("Idempotency-Key") String key,
      @RequestBody CreateItemRequest body) {
    var command =
        new CreateItemCommand(
            body.type(),
            body.title(),
            body.timezone(),
            time(body.startLocal()),
            time(body.endLocal()),
            body.categoryId() == null
                ? Sent.nothing()
                : new Sent<>(body.categoryId(), uuid(body.categoryId())),
            body.countsTowardWorkload());
    var item = creating.create(owner, command, new IdempotencyKey(uuid(key)));
    // The same for a repeat: the first answer again.
    return answer(ResponseEntity.created(URI.create(ITEMS + "/" + item.id())), item);
  }

  @GetMapping(path = ITEMS + "/{id}", produces = MediaType.APPLICATION_JSON_VALUE)
  ResponseEntity<ItemResponse> get(@CurrentOwner OwnerId owner, @PathVariable UUID id) {
    return answer(ResponseEntity.ok(), reading.get(owner, id));
  }

  private static ResponseEntity<ItemResponse> answer(
      ResponseEntity.BodyBuilder response, CalendarItem item) {
    return response.eTag("\"" + item.version() + "\"").body(ItemResponse.of(item));
  }

  /** Missing or blank text is left for the rules to report. Unreadable text is 400. */
  private static Sent<LocalDateTime> time(String text) {
    if (text == null || text.isBlank()) {
      return new Sent<>(text, null);
    }
    try {
      return new Sent<>(text, LocalDateTime.parse(text, DateTimeFormatter.ISO_LOCAL_DATE_TIME));
    } catch (DateTimeParseException e) {
      // Without the cause, which quotes the text.
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    }
  }

  private static UUID uuid(String text) {
    if (!UUID_SHAPE.matcher(text).matches()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    }
    return UUID.fromString(text);
  }
}
