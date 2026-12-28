package archfixtures.getshitdone.calendar.infrastructure;

import archfixtures.getshitdone.calendar.web.ItemController;

/** Bad (rule 10): storage that knows about a controller. */
public class PeekingRepository {
  ItemController controller;
}
