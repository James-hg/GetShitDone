package archfixtures.getshitdone.shared;

import archfixtures.getshitdone.calendar.CalendarApi;

/** Bad (rule 5): {@code shared} may not use a module. */
public class SharedUsingModule {
  CalendarApi calendar;
}
