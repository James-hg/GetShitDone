package archfixtures.getshitdone.feed.application;

import archfixtures.getshitdone.calendar.infrastructure.ItemEntity;

/** Bad (rule 4): the arrow to calendar exists, but it stops at calendar's root package. */
public class PeekingFeed {
  ItemEntity item;
}
