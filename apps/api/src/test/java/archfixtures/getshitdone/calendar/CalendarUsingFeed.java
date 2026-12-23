package archfixtures.getshitdone.calendar;

import archfixtures.getshitdone.feed.FeedApi;

/** Bad (rule 5): no arrow goes from calendar to feed, and with feed's own arrow it is a cycle. */
public class CalendarUsingFeed {
  FeedApi feed;
}
