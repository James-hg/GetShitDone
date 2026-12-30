package com.getshitdone.calendar.application;

import com.getshitdone.calendar.DateWindow;
import com.getshitdone.calendar.Occurrence;
import com.getshitdone.calendar.OccurrenceQuery;
import com.getshitdone.calendar.domain.ScreenRange;
import com.getshitdone.shared.Failure;
import com.getshitdone.shared.FieldErrors;
import com.getshitdone.shared.OwnerId;
import com.getshitdone.shared.RegionZone;
import java.time.LocalDate;
import java.util.List;
import org.springframework.stereotype.Service;

/** What appears on a screen: {@link OccurrenceQuery} with the limits of one. */
@Service
public class ListOccurrencesService {

  private final OccurrenceQuery occurrences;

  ListOccurrencesService(OccurrenceQuery occurrences) {
    this.occurrences = occurrences;
  }

  /**
   * @param zone the region name of the device's zone
   * @throws Failure {@code INVALID_FIELDS} or {@code TOO_MANY_RESULTS}
   */
  public List<Occurrence> list(OwnerId owner, LocalDate from, LocalDate to, String zone) {
    var errors = new FieldErrors();
    errors.check(() -> {
      ScreenRange.requireDays(from, to);
      return null;
    });
    var region = errors.check(() -> RegionZone.of(zone, "zone"));
    errors.throwIfAny();

    return occurrences.find(owner, DateWindow.of(from, to, region.zone()), ScreenRange.MAX_RESULTS);
  }
}
