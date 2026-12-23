package archfixtures.getshitdone.calendar;

import archfixtures.getshitdone.shared.OwnerId;
import java.util.List;

/** Allowed: a module's root package is its public interface. */
public interface CalendarApi {
  List<String> titles(OwnerId owner);
}
