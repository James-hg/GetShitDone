package archfixtures.getshitdone.calendar.domain.recurrence;

import archfixtures.getshitdone.calendar.domain.PlainItem;

/** Breaks rule 11: the calculation of dates uses an item. */
public record ItemAwareRule(PlainItem item) {}
