package archfixtures.getshitdone.calendar.domain;

import archfixtures.getshitdone.shared.OwnerId;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Allowed in domain. Arrays, enums and switches are here because a rule could reject them. */
public record PlainItem(
    OwnerId owner, UUID id, String title, Instant start, Duration length, byte[] colour) {

  public enum Kind {
    EVENT,
    TASK
  }

  public Instant end() {
    return start.plus(length);
  }

  public String describe(Kind kind) {
    return switch (kind) {
      case EVENT -> "event " + title;
      case TASK -> "task " + title;
    };
  }

  public static Kind[] kinds() {
    return Kind.values();
  }

  public static List<String> titlesOf(List<PlainItem> items) {
    return items.stream().map(PlainItem::title).toList();
  }
}
