package com.getshitdone;

import static org.assertj.core.api.Assertions.assertThat;

import com.getshitdone.support.Browser;
import com.getshitdone.support.Http;
import java.sql.Connection;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.Test;

/**
 * Deleting and undoing: acceptance 11 to 18, 20 and 24 of docs/tickets/CAL-03A.md. ChangeEventTest
 * has the others.
 */
class UndoTest extends ChangeItemTest {

  /** Acceptance 11. */
  @Test
  void aDeletionCanBeRepeatedAndUndone() {
    // So that no second passes between the two answers.
    clock.freeze();
    var sam = sam();
    var key = UUID.randomUUID();
    var event = event("categoryId", categoryId(sam, "School"));
    var path = save(sam, key, event).header("Location");
    var before = rows().get(id(path));

    var deleted = delete(sam, path, 0);
    var again = delete(sam, path, 0);

    assertThat(deleted.status()).isEqualTo(200);
    assertThat(deleted.<Integer>read("$.undo.seconds")).isEqualTo(30);
    assertThat(again.body()).isEqualTo(deleted.body());
    assertProblem(sam.get(path), 404, "NOT_FOUND");
    assertProblem(delete(sam, path, 1), 404, "NOT_FOUND");
    assertProblem(change(sam, path, 0, "title", "Java lab"), 404, "NOT_FOUND");
    assertProblem(save(sam, key, event), 409, "ALREADY_SAVED");

    assertThat(undo(sam, token(deleted)).status()).isEqualTo(204);

    before.put("version", 1);
    assertThat(rows().get(id(path))).isEqualTo(before);
    var replayed = save(sam, key, event);
    assertThat(replayed.status()).isEqualTo(201);
    assertThat(replayed.header("Location")).isEqualTo(path);
    assertProblem(delete(sam, path, 0), 412, "CHANGED_SINCE");
    // Deleted again from the new version, it is a new deletion with a new undo.
    assertThat(token(delete(sam, path, 1))).isNotEqualTo(token(deleted));
  }

  @Test
  void deletingFromAnOldVersionIsRefused() {
    var sam = sam();
    var path = saved(sam, event());
    change(sam, path, 0, "title", "Java lab");

    assertProblem(delete(sam, path, 0), 412, "CHANGED_SINCE");

    assertThat(item(sam, path)).containsEntry("version", 1);
  }

  @Test
  void theSameDeletionSentTwiceAtTheSameMomentDeletesOnce() throws Exception {
    clock.freeze();
    var sam = sam();
    var path = saved(sam, event());

    CompletableFuture<Http.Reply> first;
    CompletableFuture<Http.Reply> second;
    try (Connection holder = holding("select 1 from calendar_items for update")) {
      first = later(sam, http, "DELETE", path, ifMatch(0), null);
      second = later(sam, http, "DELETE", path, ifMatch(0), null);
      waitUntilBlocked(2);
      holder.commit();
    }

    assertThat(first.get().status()).isEqualTo(200);
    assertThat(second.get().body()).isEqualTo(first.get().body());
    assertThat(count("undo_records")).isEqualTo(1);
  }

  /** Acceptance 12. */
  @Test
  void anUndoLastsFortySeconds() {
    clock.freeze();
    var sam = sam();
    var early = saved(sam, event());
    var late = saved(sam, event());
    var earlyToken = token(delete(sam, early, 0));
    var lateToken = token(delete(sam, late, 0));

    pass(Duration.ofSeconds(39));

    assertThat(undo(sam, earlyToken).status()).isEqualTo(204);
    assertThat(token(delete(sam, late, 0))).isEqualTo(lateToken);

    pass(Duration.ofSeconds(2));

    assertProblem(undo(sam, lateToken), 409, "UNDO_UNAVAILABLE");
    assertProblem(delete(sam, late, 0), 404, "NOT_FOUND");
    // Using one again is refused too, once it is too old.
    assertProblem(undo(sam, earlyToken), 409, "UNDO_UNAVAILABLE");
  }

  @Test
  void aRepeatedChangeGetsNoUndoOnceItIsTooOld() {
    var sam = sam();
    var path = saved(sam, event());
    change(sam, path, 0, "title", "Java lab");

    pass(Duration.ofSeconds(41));
    var again = change(sam, path, 0, "title", "Java lab");

    assertThat(again.status()).isEqualTo(200);
    assertThat(again.<Map<String, Object>>read("$")).containsEntry("undo", null);
  }

  /** A repeat must not offer more time than is left of the 30 seconds. */
  @Test
  void aRepeatOffersOnlyTheTimeThatIsLeft() {
    clock.freeze();
    var sam = sam();
    var changed = saved(sam, event());
    var removed = saved(sam, event());
    var change = token(change(sam, changed, 0, "title", "Java lab"));
    var deletion = token(delete(sam, removed, 0));

    pass(Duration.ofSeconds(20));
    var changeAgain = change(sam, changed, 0, "title", "Java lab");
    var deleteAgain = delete(sam, removed, 0);

    assertThat(token(changeAgain)).isEqualTo(change);
    assertThat(changeAgain.<Integer>read("$.undo.seconds")).isEqualTo(10);
    assertThat(token(deleteAgain)).isEqualTo(deletion);
    assertThat(deleteAgain.<Integer>read("$.undo.seconds")).isEqualTo(10);

    // Only whole seconds count.
    pass(Duration.ofMillis(9_999));
    assertThat(change(sam, changed, 0, "title", "Java lab").<Integer>read("$.undo.seconds"))
        .isEqualTo(1);
    assertThat(delete(sam, removed, 0).<Integer>read("$.undo.seconds")).isEqualTo(1);

    pass(Duration.ofMillis(1));
    var changeLate = change(sam, changed, 0, "title", "Java lab");
    var deleteLate = delete(sam, removed, 0);

    assertThat(changeLate.status()).isEqualTo(200);
    assertThat(changeLate.<Map<String, Object>>read("$")).containsEntry("undo", null);
    assertThat(token(deleteLate)).isEqualTo(deletion);
    assertThat(deleteLate.<Integer>read("$.undo.seconds")).isEqualTo(1);

    pass(Duration.ofSeconds(9));
    assertThat(delete(sam, removed, 0).<Integer>read("$.undo.seconds")).isEqualTo(1);
    // The server still accepts it for those who pressed in time.
    assertThat(undo(sam, deletion).status()).isEqualTo(204);
    assertThat(undo(sam, change).status()).isEqualTo(204);
  }

  @Test
  void theNextChangeDeletesThatPersonsOldRecords() {
    var sam = sam();
    var ana = ana();
    var sams = saved(sam, event());
    var anas = saved(ana, event());
    change(sam, sams, 0, "title", "one");
    change(ana, anas, 0, "title", "one");

    pass(Duration.ofSeconds(41));
    var kept = token(change(sam, sams, 1, "title", "two"));

    assertThat(records(sams)).containsExactly(UUID.fromString(kept));
    assertThat(records(anas)).hasSize(1);

    pass(Duration.ofSeconds(41));
    token(delete(sam, sams, 2));
    assertThat(records(sams)).hasSize(1);

    pass(Duration.ofSeconds(41));
    assertThat(sam.delete(CATEGORIES + "/" + categoryId(sam, "School")).status()).isEqualTo(200);
    assertThat(records(sams)).isEmpty();
  }

  /** Acceptance 13. */
  @Test
  void anUndoDoesNotEraseANewerChange() {
    var sam = sam();
    var path = saved(sam, event());
    var first = token(change(sam, path, 0, "title", "one"));
    change(sam, path, 1, "title", "two");

    assertProblem(undo(sam, first), 409, "UNDO_UNAVAILABLE");

    assertThat(item(sam, path)).containsEntry("title", "two").containsEntry("version", 2);
  }

  /** Acceptance 14. */
  @Test
  void anUndoSentTwiceIsDoneOnce() throws Exception {
    var sam = sam();
    var path = saved(sam, event());
    var deletion = token(delete(sam, path, 0));

    assertThat(undo(sam, deletion).status()).isEqualTo(204);
    assertThat(undo(sam, deletion).status()).isEqualTo(204);
    assertThat(item(sam, path)).containsEntry("version", 1);

    var change = token(change(sam, path, 1, "title", "Java lab"));
    CompletableFuture<Http.Reply> first;
    CompletableFuture<Http.Reply> second;
    try (Connection holder = holding("select 1 from calendar_items for update")) {
      first = later(sam, http, "POST", UNDO, Map.of(), body("token", change));
      second = later(sam, http, "POST", UNDO, Map.of(), body("token", change));
      waitUntilBlocked(2);
      holder.commit();
    }

    assertThat(first.get().status()).isEqualTo(204);
    assertThat(second.get().status()).isEqualTo(204);
    assertThat(item(sam, path)).containsEntry("version", 3).containsEntry("title", "Java lecture");
  }

  /** Acceptance 15. */
  @Test
  void aDeletedCategoryComesBackWithItsEvents() {
    var sam = sam();
    var school = categoryId(sam, "School");
    var categories = sam.get(CATEGORIES).body();
    var paths = threeIn(sam, school);
    var other = saved(sam, event("categoryId", categoryId(sam, "Work")));
    var before = rows();

    var deleted = sam.delete(CATEGORIES + "/" + school);
    assertThat(undo(sam, token(deleted)).status()).isEqualTo(204);

    assertThat(sam.get(CATEGORIES).body()).isEqualTo(categories);
    paths.forEach(path -> before.get(id(path)).put("version", 2));
    assertThat(rows()).isEqualTo(before);
    assertThat(item(sam, other)).containsEntry("version", 0);
    assertThat(undo(sam, token(deleted)).status()).isEqualTo(204);
    assertThat(rows()).isEqualTo(before);
  }

  @Test
  void anEmptyCategoryComesBackToo() {
    var sam = sam();
    var categories = sam.get(CATEGORIES).body();

    var deleted = sam.delete(CATEGORIES + "/" + categoryId(sam, "School"));
    assertThat(undo(sam, token(deleted)).status()).isEqualTo(204);

    assertThat(sam.get(CATEGORIES).body()).isEqualTo(categories);
  }

  /** Acceptance 16. */
  @Test
  void aCategoryStaysDeletedIfOneOfItsEventsWasEdited() {
    var sam = sam();
    var school = categoryId(sam, "School");
    var paths = threeIn(sam, school);
    var deletion = token(sam.delete(CATEGORIES + "/" + school));
    change(sam, paths.get(1), 1, "title", "Java lab");
    var before = rows();
    var categories = sam.get(CATEGORIES).body();

    assertProblem(undo(sam, deletion), 409, "UNDO_UNAVAILABLE");

    assertThat(rows()).isEqualTo(before);
    assertThat(sam.get(CATEGORIES).body()).isEqualTo(categories);
  }

  @Test
  void aCategoryStaysDeletedIfOneOfItsEventsWasDeleted() {
    var sam = sam();
    var school = categoryId(sam, "School");
    var paths = threeIn(sam, school);
    var deletion = token(sam.delete(CATEGORIES + "/" + school));
    delete(sam, paths.get(1), 1);
    var before = rows();

    assertProblem(undo(sam, deletion), 409, "UNDO_UNAVAILABLE");

    assertThat(rows()).isEqualTo(before);
  }

  @Test
  void aCategoryStaysDeletedIfItsNameWasTaken() {
    var sam = sam();
    var school = categoryId(sam, "School");
    threeIn(sam, school);
    var deletion = token(sam.delete(CATEGORIES + "/" + school));
    var added = body("name", "school", "color", "#000000", "countsTowardWorkload", true);
    assertThat(sam.post(CATEGORIES, added).status()).isEqualTo(201);
    var before = rows();
    var categories = sam.get(CATEGORIES).body();

    assertProblem(undo(sam, deletion), 409, "UNDO_UNAVAILABLE");

    assertThat(rows()).isEqualTo(before);
    assertThat(sam.get(CATEGORIES).body()).isEqualTo(categories);
  }

  /** Acceptance 17, for a deletion and for a change. */
  @Test
  void anEventWhoseCategoryHasGoneComesBackWithoutOne() {
    var sam = sam();
    var school = categoryId(sam, "School");
    var deletedPath = saved(sam, event("categoryId", school));
    var changedPath = saved(sam, event("categoryId", school));
    var deletion = token(delete(sam, deletedPath, 0));
    var change = token(change(sam, changedPath, 0, "categoryId", null));
    sam.delete(CATEGORIES + "/" + school);

    assertThat(undo(sam, deletion).status()).isEqualTo(204);
    assertThat(undo(sam, change).status()).isEqualTo(204);

    for (var path : List.of(deletedPath, changedPath)) {
      assertThat(item(sam, path))
          .containsEntry("categoryId", null)
          .containsEntry("countsTowardWorkload", true);
    }
  }

  /**
   * Acceptance 18. With the category locked by somebody else, a change that joins it and an undo
   * must wait without holding the item: the deletion holding the category will ask for the item.
   */
  @Test
  void theCategoryIsLockedBeforeTheItem() throws Exception {
    var sam = sam();
    var school = categoryId(sam, "School");
    var work = categoryId(sam, "Work");
    var path = saved(sam, event("categoryId", work));
    var lock = "select 1 from categories for update";

    CompletableFuture<Http.Reply> changing;
    try (Connection holder = holding(lock)) {
      changing = later(sam, http, "PATCH", path, ifMatch(0), body("categoryId", school));
      waitUntilBlocked(1);
      assertThat(isUnlocked(path)).isTrue();
      holder.commit();
    }
    var change = token(changing.get());

    CompletableFuture<Http.Reply> undoing;
    try (Connection holder = holding(lock)) {
      undoing = later(sam, http, "POST", UNDO, Map.of(), body("token", change));
      waitUntilBlocked(1);
      assertThat(isUnlocked(path)).isTrue();
      holder.commit();
    }
    assertThat(undoing.get().status()).isEqualTo(204);
  }

  /** Acceptance 18. */
  @Test
  void deletingACategoryWhileItsEventsAreEditedDeletedAndUndoneLosesNothing() throws Exception {
    var sam = sam();
    for (var round = 0; round < 25; round++) {
      var name = "Round " + round;
      var added = body("name", name, "color", "#000000", "countsTowardWorkload", true);
      var category = sam.post(CATEGORIES, added).<String>read("$.id");
      var edited = saved(sam, event("categoryId", category));
      var removed = saved(sam, event("categoryId", category));
      var changed = saved(sam, event("categoryId", category));
      var restored = saved(sam, event("categoryId", category));
      var joining = saved(sam, event());
      var undoChange = token(change(sam, changed, 0, "title", "one"));
      var undoDelete = token(delete(sam, restored, 0));

      var requests = new ArrayList<CompletableFuture<Http.Reply>>();
      var categoryPath = CATEGORIES + "/" + category;
      requests.add(later(sam, http, "DELETE", categoryPath, Map.of(), null));
      requests.add(later(sam, http, "PATCH", edited, ifMatch(0), body("title", "two")));
      requests.add(later(sam, http, "PATCH", joining, ifMatch(0), body("categoryId", category)));
      requests.add(later(sam, http, "DELETE", removed, ifMatch(0), null));
      requests.add(later(sam, http, "POST", UNDO, Map.of(), body("token", undoChange)));
      requests.add(later(sam, http, "POST", UNDO, Map.of(), body("token", undoDelete)));

      for (var request : requests) {
        // Refused is fine: somebody else got there first. Failing is not.
        assertThat(request.get().status()).isIn(200, 204, 409, 412, 422);
      }
      assertThat(requests.getFirst().get().status()).isEqualTo(200);
      for (var path : List.of(edited, changed, restored, joining)) {
        assertThat(item(sam, path)).containsEntry("categoryId", null);
      }
    }
  }

  /** Acceptance 18, undoing the category itself. */
  @Test
  void anUndoOfACategoryWhileItsEventsAreEditedIsAllOrNothing() throws Exception {
    var sam = sam();
    for (var round = 0; round < 25; round++) {
      var added = body("name", "Round " + round, "color", "#000000", "countsTowardWorkload", true);
      var category = sam.post(CATEGORIES, added).<String>read("$.id");
      var paths = threeIn(sam, category);
      var deletion = token(sam.delete(CATEGORIES + "/" + category));

      var undoing = later(sam, http, "POST", UNDO, Map.of(), body("token", deletion));
      var editing = later(sam, http, "PATCH", paths.get(0), ifMatch(1), body("title", "two"));
      var deleting = later(sam, http, "DELETE", paths.get(2), ifMatch(1), null);

      var undone = undoing.get().status();
      assertThat(undone).isIn(204, 409);
      // The undo raises the versions, so it is either first or refused.
      assertThat(editing.get().status()).isIn(200, 412);
      assertThat(deleting.get().status()).isIn(200, 412);
      var expected = undone == 204 ? category : null;
      assertThat(item(sam, paths.get(1))).containsEntry("categoryId", expected);
      assertThat(item(sam, paths.get(0))).containsEntry("categoryId", expected);
      if (deleting.get().status() == 200) {
        assertThat(undone).isEqualTo(409);
        assertProblem(sam.get(paths.get(2)), 404, "NOT_FOUND");
      } else {
        assertThat(item(sam, paths.get(2))).containsEntry("categoryId", expected);
      }
    }
  }

  /** Later waves add rows that belong to an item. Undo must not remove the item from under them. */
  @Test
  void undoWritesOverARowThatStillExists() {
    var sam = sam();
    var path = saved(sam, event());
    jdbc.sql(
            "create table belonging (item_id uuid references calendar_items (id) on delete cascade)")
        .update();
    try {
      jdbc.sql("insert into belonging values (?)").param(UUID.fromString(id(path))).update();
      var change = token(change(sam, path, 0, "title", "Java lab"));

      assertThat(undo(sam, change).status()).isEqualTo(204);

      assertThat(count("belonging")).isEqualTo(1);
    } finally {
      jdbc.sql("drop table belonging").update();
    }
  }

  /** Acceptance 20. */
  @Test
  void anotherPersonsEventAndUndoLookLikeMissingOnes() {
    var sam = sam();
    var ana = ana();
    var sams = saved(sam, event());
    var samsUndo = token(change(sam, sams, 0, "title", "Java lab"));
    var missing = ITEMS + "/" + UUID.randomUUID();
    var before = rows();

    var foreignChange = change(ana, sams, 1, "title", "Taken over");
    var foreignDelete = delete(ana, sams, 1);
    var foreignUndo = undo(ana, samsUndo);

    assertProblem(foreignChange, 404, "NOT_FOUND");
    assertProblem(foreignDelete, 404, "NOT_FOUND");
    assertProblem(foreignUndo, 409, "UNDO_UNAVAILABLE");
    assertThat(withoutRequestId(foreignChange))
        .isEqualTo(withoutRequestId(change(ana, missing, 1, "title", "Taken over")));
    assertThat(withoutRequestId(foreignDelete))
        .isEqualTo(withoutRequestId(delete(ana, missing, 1)));
    assertThat(withoutRequestId(foreignUndo))
        .isEqualTo(withoutRequestId(undo(ana, UUID.randomUUID().toString())));
    assertThat(rows()).isEqualTo(before);
    assertThat(undo(sam, samsUndo).status()).isEqualTo(204);
    // Nor can Ana repeat Sam's deletion to get its undo.
    delete(sam, sams, 2);
    assertProblem(delete(ana, sams, 2), 404, "NOT_FOUND");
  }

  /**
   * Acceptance 20. A deleted event is also missing as far as Ana can see, which is what undoing its
   * deletion expects. Only the record's owner stands in the way.
   */
  @Test
  void anotherPersonCannotBringBackADeletedEvent() {
    var sam = sam();
    var ana = ana();
    var path = saved(sam, event());
    var deletion = token(delete(sam, path, 0));

    var foreign = undo(ana, deletion);

    assertProblem(foreign, 409, "UNDO_UNAVAILABLE");
    assertThat(withoutRequestId(foreign))
        .isEqualTo(withoutRequestId(undo(ana, UUID.randomUUID().toString())));
    assertProblem(sam.get(path), 404, "NOT_FOUND");
    assertThat(undo(sam, deletion).status()).isEqualTo(204);
    assertThat(item(sam, path)).containsEntry("version", 1);
  }

  /** Acceptance 20. A category without events has no item to be refused for. */
  @Test
  void anotherPersonCannotBringBackADeletedCategory() {
    var sam = sam();
    var ana = ana();
    var school = categoryId(sam, "School");
    var path = saved(sam, event("categoryId", school));
    var categories = sam.get(CATEGORIES).body();
    var withEvent = token(sam.delete(CATEGORIES + "/" + school));
    var empty = token(sam.delete(CATEGORIES + "/" + categoryId(sam, "Health")));
    var left = sam.get(CATEGORIES).body();
    var anas = ana.get(CATEGORIES).body();
    var rows = rows();

    for (var deletion : List.of(withEvent, empty)) {
      var foreign = undo(ana, deletion);
      assertProblem(foreign, 409, "UNDO_UNAVAILABLE");
      assertThat(withoutRequestId(foreign))
          .isEqualTo(withoutRequestId(undo(ana, UUID.randomUUID().toString())));
    }

    assertThat(sam.get(CATEGORIES).body()).isEqualTo(left);
    assertThat(ana.get(CATEGORIES).body()).isEqualTo(anas);
    assertThat(rows()).isEqualTo(rows);
    assertThat(undo(sam, withEvent).status()).isEqualTo(204);
    assertThat(undo(sam, empty).status()).isEqualTo(204);
    assertThat(sam.get(CATEGORIES).body()).isEqualTo(categories);
    assertThat(item(sam, path)).containsEntry("categoryId", school);
  }

  @Test
  void undoingNeedsALoginATokenAndAReadableBody() {
    var sam = sam();
    var anonymous = http.csrfHeaders();
    var body = body("token", UUID.randomUUID().toString());
    assertProblem(http.send("POST", UNDO, anonymous, body), 401, "UNAUTHENTICATED");
    var noToken = sam.headers();
    noToken.remove("X-XSRF-TOKEN");
    assertProblem(http.send("POST", UNDO, noToken, body), 403, "CSRF_INVALID");
    for (var bad : List.of("{}", "{\"token\":null}", "{\"token\":\"banana\"}", "")) {
      assertProblem(sam.post(UNDO, bad), 400, "MALFORMED_REQUEST");
    }
  }

  /** Acceptance 24. */
  @Test
  void deletingAnAccountRemovesItsUndoRecords() {
    var sam = sam();
    delete(sam, saved(sam, event()), 0);
    assertThat(count("undo_records")).isEqualTo(1);

    jdbc.sql("delete from users").update();

    assertThat(count("undo_records")).isZero();
  }

  private static List<String> threeIn(Browser sam, String category) {
    return List.of(
        saved(sam, event("categoryId", category)),
        saved(sam, event("categoryId", category)),
        saved(sam, event("categoryId", category)));
  }

  private List<UUID> records(String path) {
    return jdbc.sql("select id from undo_records where item_id = ?")
        .param(UUID.fromString(id(path)))
        .query(UUID.class)
        .list();
  }
}
