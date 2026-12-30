package com.getshitdone.calendar;

import com.getshitdone.shared.Failure;
import com.getshitdone.shared.OwnerId;
import java.util.List;

/** The one way to read what appears between two dates. */
public interface OccurrenceQuery {

  /**
   * Everything of the owner's that overlaps the window, by start, then end, then title. What ends
   * exactly as the window starts, or starts exactly as it ends, is left out.
   *
   * @param maxResults the most that the caller will take
   * @throws Failure {@code TOO_MANY_RESULTS} if there are more: a list is never cut short
   */
  List<Occurrence> find(OwnerId owner, DateWindow window, int maxResults);
}
