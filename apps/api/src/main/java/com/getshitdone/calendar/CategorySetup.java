package com.getshitdone.calendar;

import com.getshitdone.shared.OwnerId;

/** How other modules set up the categories of a new account. */
public interface CategorySetup {

  /** Adds the categories a new account starts with. Must run inside the caller's transaction. */
  void createDefaults(OwnerId owner);
}
