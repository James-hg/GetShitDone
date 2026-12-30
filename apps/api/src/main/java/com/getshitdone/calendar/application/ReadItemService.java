package com.getshitdone.calendar.application;

import com.getshitdone.calendar.domain.CalendarItem;
import com.getshitdone.shared.Failure;
import com.getshitdone.shared.OwnerId;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** One item of the person who is logged in. */
@Service
public class ReadItemService {

  private final ItemRepository items;

  ReadItemService(ItemRepository items) {
    this.items = items;
  }

  /**
   * @throws Failure {@code NOT_FOUND}
   */
  @Transactional(readOnly = true)
  public CalendarItem get(OwnerId owner, UUID id) {
    return items
        .find(owner, id)
        .orElseThrow(() -> new Failure(Failure.Kind.NOT_FOUND, "NOT_FOUND"));
  }
}
