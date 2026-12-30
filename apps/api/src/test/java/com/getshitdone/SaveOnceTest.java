package com.getshitdone;

import static org.assertj.core.api.Assertions.assertThat;

import com.getshitdone.support.Http;
import java.sql.Connection;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/**
 * Saving exactly once, and at the same moment as other requests: acceptance 3 to 9, 15 and 17 of
 * docs/tickets/CAL-01A.md.
 */
class SaveOnceTest extends ItemTest {

  /** A trigger that stops a request here until the test lets go. */
  private static final String WAIT = "select pg_advisory_xact_lock(4242)";

  /** Acceptance 3. */
  @Test
  void sendingTheSameAgainAnswersTheFirstSave() {
    var sam = sam();
    var key = UUID.randomUUID();
    var event = event("categoryId", categoryId(sam, "School"));
    var first = save(sam, key, event);

    var again = save(sam, key, event);

    assertThat(again.status()).isEqualTo(201);
    assertThat(again.body()).isEqualTo(first.body());
    assertThat(again.header("Location")).isEqualTo(first.header("Location"));
    assertThat(again.header("ETag")).isEqualTo(first.header("ETag"));
    assertThat(count("calendar_items")).isEqualTo(1);
  }

  /** Acceptance 4. */
  @Test
  void twoIdenticalRequestsAtTheSameMomentSaveOneEvent() throws Exception {
    var sam = sam();
    var headers = headersWith(sam, UUID.randomUUID());
    var body = Http.json(event());

    CompletableFuture<Http.Reply> first;
    CompletableFuture<Http.Reply> second;
    // Lets both read but neither add an event, so that the second arrives before the first ends.
    try (Connection holder = holding("lock table calendar_items in share mode")) {
      first = http.postAsync(ITEMS, headers, body);
      second = http.postAsync(ITEMS, headers, body);
      waitUntilBlocked(2);
      holder.commit();
    }

    assertThat(List.of(first.get(), second.get()))
        .extracting(Http.Reply::status)
        .containsExactly(201, 201);
    assertThat(first.get().body()).isEqualTo(second.get().body());
    assertThat(count("calendar_items")).isEqualTo(1);
    assertThat(count("item_requests")).isEqualTo(1);
  }

  /** Acceptance 5, for every field, and for text that only trimming or defaults would equate. */
  @ParameterizedTest
  @CsvSource({
    "title,                Java lab",
    "title,                'Java lecture '",
    "timezone,             America/Toronto",
    "startLocal,           2027-01-04T09:01",
    "startLocal,           2027-01-04T09:00:00",
    "endLocal,             2027-01-04T11:01",
    "countsTowardWorkload, false",
    "blocksAvailability,   true",
    "description,          Notes",
    "location,             Room 1",
    "allDay,               false",
    "startDate,            2027-01-04",
    "endDate,              2027-01-05",
    "type,                 TASK"
  })
  void theSameKeyWithOtherDetailsIsRefused(String field, String value) {
    var sam = sam();
    var key = UUID.randomUUID();
    var first = save(sam, key, event());

    var other = save(sam, key, event(field, value));

    assertProblem(other, 409, "ALREADY_SAVED");
    assertThat(count("calendar_items")).isEqualTo(1);
    assertThat(sam.get(first.header("Location")).body()).isEqualTo(first.body());
  }

  @Test
  void addingACategoryUnderTheSameKeyIsRefused() {
    var sam = sam();
    var key = UUID.randomUUID();
    var first = save(sam, key, event());

    var other = save(sam, key, event("categoryId", categoryId(sam, "School")));

    assertProblem(other, 409, "ALREADY_SAVED");
    assertThat(sam.get(first.header("Location")).body()).isEqualTo(first.body());
  }

  /** Acceptance 6. */
  @Test
  void aRefusedSaveDoesNotUseUpItsKey() {
    var sam = sam();
    var key = UUID.randomUUID();
    assertThat(fieldErrors(save(sam, key, event("title", "")))).containsExactly("title REQUIRED");
    var unknown = event("categoryId", UUID.randomUUID().toString());
    assertThat(fieldErrors(save(sam, key, unknown))).containsExactly("categoryId UNKNOWN");
    assertThat(count("item_requests")).isZero();

    assertThat(save(sam, key, event()).status()).isEqualTo(201);
  }

  /** Acceptance 7. */
  @Test
  void aFailureAfterTheEventIsAddedLeavesNeitherEventNorKey() {
    var sam = sam();
    var key = UUID.randomUUID();
    // Recording the event against the key is the step after adding it.
    jdbc.sql(
            "create function refuse() returns trigger language plpgsql as"
                + " $$ begin raise exception 'refused by the test'; end $$")
        .update();
    jdbc.sql(
            "create trigger refuse before update on item_requests"
                + " for each row execute function refuse()")
        .update();
    try {
      assertProblem(save(sam, key, event()), 500, "INTERNAL");

      assertThat(count("calendar_items")).isZero();
      assertThat(count("item_requests")).isZero();
    } finally {
      jdbc.sql("drop function refuse() cascade").update();
    }

    assertThat(save(sam, key, event()).status()).isEqualTo(201);
    assertThat(count("calendar_items")).isEqualTo(1);
  }

  /** Acceptance 8, saving. */
  @Test
  void anotherPersonsKeyIsNoConcernOfMine() {
    var sam = sam();
    var ana = ana();
    var key = UUID.randomUUID();
    var sams = save(sam, key, event());

    var anas = save(ana, key, event());

    assertThat(anas.status()).isEqualTo(201);
    assertThat(anas.<String>read("$.id")).isNotEqualTo(sams.<String>read("$.id"));
    assertThat(ana.get(anas.header("Location")).status()).isEqualTo(200);
    assertThat(count("calendar_items")).isEqualTo(2);
  }

  @Test
  void aRepeatShowsTheEventAsItIsNow() {
    var sam = sam();
    var key = UUID.randomUUID();
    var school = categoryId(sam, "School");
    var event = event("categoryId", school);
    var first = save(sam, key, event);
    assertThat(sam.delete(CATEGORIES + "/" + school).status()).isEqualTo(200);

    var again = save(sam, key, event);

    assertThat(again.status()).isEqualTo(201);
    assertThat(again.<String>read("$.id")).isEqualTo(first.<String>read("$.id"));
    assertThat(again.<String>read("$.categoryId")).isNull();
    assertThat(again.header("ETag")).isEqualTo("\"1\"");
  }

  @Test
  void aRepeatDoesNotBringBackADeletedEvent() {
    var sam = sam();
    var key = UUID.randomUUID();
    var saved = save(sam, key, event());
    var deleted = sam.delete(saved.header("Location"), Map.of("If-Match", "\"0\""));
    assertThat(deleted.status()).isEqualTo(200);

    assertProblem(save(sam, key, event()), 409, "ALREADY_SAVED");
    assertThat(count("calendar_items")).isZero();
  }

  /** Acceptance 15, when the save gets to the category first. */
  @Test
  void aCategoryDeletedWhileAnEventIsBeingSavedInItWaitsForTheEvent() throws Exception {
    var sam = sam();
    var school = categoryId(sam, "School");
    var headers = headersWith(sam, UUID.randomUUID());
    var body = Http.json(event("categoryId", school));

    CompletableFuture<Http.Reply> saving;
    CompletableFuture<Http.Reply> deleting;
    // Stops the save after the event is added, before it commits.
    pauseBefore("update on item_requests");
    try {
      try (Connection holder = holding(WAIT)) {
        saving = http.postAsync(ITEMS, headers, body);
        waitUntilBlocked(1);
        deleting = CompletableFuture.supplyAsync(() -> sam.delete(CATEGORIES + "/" + school));
        waitUntilBlocked(2);
        holder.commit();
      }
      assertThat(deleting.get().status()).isEqualTo(200);
      assertThat(saving.get().status()).isEqualTo(201);
    } finally {
      stopPausing();
    }

    var saved = sam.get(saving.get().header("Location"));
    assertThat(saved.<String>read("$.categoryId")).isNull();
    assertThat(saved.header("ETag")).isEqualTo("\"1\"");
  }

  /** Acceptance 15, when the deletion gets to the category first. */
  @Test
  void anEventSavedWhileItsCategoryIsBeingDeletedFindsNoCategory() throws Exception {
    var sam = sam();
    var school = categoryId(sam, "School");
    var key = UUID.randomUUID();
    var headers = headersWith(sam, key);
    var body = Http.json(event("categoryId", school));

    CompletableFuture<Http.Reply> saving;
    CompletableFuture<Http.Reply> deleting;
    // Stops the deletion after it has detached the events, before it commits.
    pauseBefore("delete on categories");
    try {
      try (Connection holder = holding(WAIT)) {
        deleting = CompletableFuture.supplyAsync(() -> sam.delete(CATEGORIES + "/" + school));
        waitUntilBlocked(1);
        saving = http.postAsync(ITEMS, headers, body);
        waitUntilBlocked(2);
        holder.commit();
      }
      assertThat(deleting.get().status()).isEqualTo(200);
      assertThat(fieldErrors(saving.get())).containsExactly("categoryId UNKNOWN");
    } finally {
      stopPausing();
    }

    assertThat(count("calendar_items")).isZero();
    assertThat(count("item_requests")).isZero();
  }

  /** Acceptance 17. */
  @Test
  void aSaveForgetsThatPersonsKeysOfMoreThanADayAgo() {
    var sam = sam();
    var ana = ana();
    var old = UUID.randomUUID();
    var anas = UUID.randomUUID();
    save(sam, old, event());
    save(ana, anas, event());
    clock.advance(Duration.ofHours(2));
    var recent = UUID.randomUUID();
    var first = save(sam, recent, event());

    clock.advance(Duration.ofHours(23));
    assertThat(save(sam, event()).status()).isEqualTo(201);

    assertThat(keys()).doesNotContain(old).contains(recent, anas);
    assertThat(save(sam, recent, event()).body()).isEqualTo(first.body());
  }

  private List<UUID> keys() {
    return jdbc.sql("select key from item_requests").query(UUID.class).list();
  }

  private void pauseBefore(String event) {
    jdbc.sql(
            "create function pause() returns trigger language plpgsql as $$ begin "
                + WAIT.replace("select", "perform")
                + "; if tg_op = 'DELETE' then return old; end if; return new; end $$")
        .update();
    jdbc.sql("create trigger pause before " + event + " for each row execute function pause()")
        .update();
  }

  private void stopPausing() {
    jdbc.sql("drop function pause() cascade").update();
  }
}
