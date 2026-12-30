package com.getshitdone.calendar.web;

import com.getshitdone.calendar.application.ChangeItemService;
import com.getshitdone.calendar.application.CreateItemCommand;
import com.getshitdone.calendar.application.CreateItemCommand.Sent;
import com.getshitdone.calendar.application.CreateItemService;
import com.getshitdone.calendar.application.ReadItemService;
import com.getshitdone.calendar.domain.CalendarItem;
import com.getshitdone.calendar.domain.IdempotencyKey;
import com.getshitdone.calendar.domain.ItemChange;
import com.getshitdone.calendar.domain.ItemChange.Given;
import com.getshitdone.shared.Failure;
import com.getshitdone.shared.OwnerId;
import com.getshitdone.shared.web.CurrentOwner;
import java.net.URI;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.UUID;
import java.util.function.Function;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
class ItemController {

  private static final String ITEMS = "/api/v1/items";

  /** One strong tag holding a whole number. */
  private static final Pattern VERSION_TAG = Pattern.compile("\"([0-9]{1,18})\"");

  private final CreateItemService creating;
  private final ReadItemService reading;
  private final ChangeItemService changing;

  ItemController(CreateItemService creating, ReadItemService reading, ChangeItemService changing) {
    this.creating = creating;
    this.reading = reading;
    this.changing = changing;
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
            body.allDay(),
            date(body.startDate()),
            date(body.endDate()),
            body.timezone(),
            time(body.startLocal()),
            time(body.endLocal()),
            body.categoryId() == null
                ? Sent.nothing()
                : new Sent<>(body.categoryId(), Uuids.parse(body.categoryId())),
            body.countsTowardWorkload(),
            body.blocksAvailability(),
            body.description(),
            body.location());
    var item = creating.create(owner, command, new IdempotencyKey(Uuids.parse(key)));
    // The same for a repeat: the first answer again.
    return answer(ResponseEntity.created(URI.create(ITEMS + "/" + item.id())), item);
  }

  @GetMapping(path = ITEMS + "/{id}", produces = MediaType.APPLICATION_JSON_VALUE)
  ResponseEntity<ItemResponse> get(@CurrentOwner OwnerId owner, @PathVariable UUID id) {
    return answer(ResponseEntity.ok(), reading.get(owner, id));
  }

  @PatchMapping(
      path = ITEMS + "/{id}",
      consumes = MediaType.APPLICATION_JSON_VALUE,
      produces = MediaType.APPLICATION_JSON_VALUE)
  ResponseEntity<ItemChangedResponse> change(
      @CurrentOwner OwnerId owner,
      @PathVariable UUID id,
      @RequestHeader(name = "If-Match", required = false) String ifMatch,
      @RequestBody ItemChangeRequest body) {
    var changed = changing.change(owner, id, version(ifMatch), change(body));
    var item = changed.item();
    var undo = changed.undo().map(UndoResponse::of).orElse(null);
    return ResponseEntity.ok()
        .eTag(tag(item))
        .body(new ItemChangedResponse(ItemResponse.of(item), undo));
  }

  @DeleteMapping(path = ITEMS + "/{id}", produces = MediaType.APPLICATION_JSON_VALUE)
  DeletedResponse delete(
      @CurrentOwner OwnerId owner,
      @PathVariable UUID id,
      @RequestHeader(name = "If-Match", required = false) String ifMatch) {
    return new DeletedResponse(UndoResponse.of(changing.delete(owner, id, version(ifMatch))));
  }

  private static ItemChange change(ItemChangeRequest body) {
    return new ItemChange(
        body.title,
        body.type,
        body.allDay,
        given(body.startDate, text -> date(text).value()),
        given(body.endDate, text -> date(text).value()),
        body.timezone,
        given(body.startLocal, text -> time(text).value()),
        given(body.endLocal, text -> time(text).value()),
        given(body.categoryId, text -> text == null ? null : Uuids.parse(text)),
        body.countsTowardWorkload,
        body.blocksAvailability,
        body.description,
        body.location);
  }

  private static <T> Given<T> given(Given<String> sent, Function<String, T> read) {
    return sent == null ? null : new Given<>(read.apply(sent.value()));
  }

  private static long version(String ifMatch) {
    if (ifMatch == null) {
      throw new Failure(Failure.Kind.VERSION_MISSING, "VERSION_REQUIRED");
    }
    var tag = VERSION_TAG.matcher(ifMatch);
    if (!tag.matches()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    }
    return Long.parseLong(tag.group(1));
  }

  private static String tag(CalendarItem item) {
    return "\"" + item.version() + "\"";
  }

  private static ResponseEntity<ItemResponse> answer(
      ResponseEntity.BodyBuilder response, CalendarItem item) {
    return response.eTag(tag(item)).body(ItemResponse.of(item));
  }

  /** As for {@link #time}. */
  private static Sent<LocalDate> date(String text) {
    if (text == null || text.isBlank()) {
      return new Sent<>(text, null);
    }
    return new Sent<>(text, IsoDate.parse(text));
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
}
