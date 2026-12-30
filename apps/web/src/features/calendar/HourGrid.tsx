import { type CSSProperties, useLayoutEffect, useRef } from "react";
import { dayName, shortDayName } from "@/features/dates/dates";
import type { Place } from "@/features/dates/places";
import { useWide } from "@/features/dates/useWide";
import { eventHref } from "@/features/events/pages";
import { EventCard } from "@/features/occurrences/EventCard";
import type { Shown } from "@/features/occurrences/useOccurrences";
import { isOn, minutesOf, read } from "@/features/occurrences/words";
import { lastDayOf } from "@/features/events/when";
import { keyOf, type Timed, type Times } from "./drag";
import { DAY_MINUTES, placeEvents } from "./placeEvents";
import styles from "./HourGrid.module.css";
import { useGridDrag } from "./useGridDrag";

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const OPENS_AT = 8 * 60;

// The part of an occurrence that falls on one day, in minutes after midnight. A
// reminder has no length: it is drawn as short as a box can be.
function spanOn(event: Timed, date: string) {
  const start = read(event.startAt);
  const from = start.date === date ? minutesOf(start.time) : 0;
  if (!event.endAt) return { start: from, end: from };
  const end = read(event.endAt);
  return {
    start: from,
    end: end.date === date ? minutesOf(end.time) : DAY_MINUTES,
  };
}

// Labelled lists for each day given, side by side against the hours, each item
// at its time, under a row for those that are all day. Several days on a narrow
// window have no room for that, and follow one another as plain lists.
export function HourGrid({
  days,
  today,
  events,
  shown,
  saving,
  onHold,
  onDrop,
}: {
  days: string[];
  today: string;
  events: Shown[];
  // What Calendar shows, which an item's page returns to.
  shown: Place;
  // The items whose drop has not been answered, which cannot be dragged.
  saving: Set<string>;
  onHold: (holding: boolean) => void;
  onDrop: (item: Timed, times: Times) => void;
}) {
  const wide = useWide();
  const grid = wide || days.length === 1;
  const scroller = useRef<HTMLDivElement>(null);
  const scrolledTo = useRef<number | null>(null);
  const { held, onPointerDown } = useGridDrag({
    scroller,
    enabled: grid,
    items: events.filter((event): event is Timed => !event.allDay),
    saving,
    onHold(holding) {
      // Whoever drags has placed the grid, which stays where it is from then.
      if (holding) scrolledTo.current = -1;
      onHold(holding);
    },
    onDrop,
  });
  const columns = days.map((date) => {
    const found = events.filter((event) => isOn(event, date));
    const timed = found.filter((event) => !event.allDay);
    const places = placeEvents(timed.map((event) => spanOn(event, date)));
    // What is in hand keeps its place in the sharing out, so that nothing else
    // moves, and is drawn over the rest where it would be dropped.
    const slots = timed
      .map((event, index) => ({ event, place: places[index]!, held: false }))
      .filter(({ event }) => keyOf(event) !== held?.key);
    if (held && isOn(held.preview, date)) {
      const [place] = placeEvents([spanOn(held.preview, date)]);
      slots.push({ event: held.preview, place: place!, held: true });
    }
    return { date, allDay: found.filter((event) => event.allDay), slots };
  });
  // How many the fullest all-day row has, which sets how tall the row is.
  const most = Math.max(0, ...columns.map(({ allDay }) => allDay.length));
  // 08:00, or earlier for what starts earlier on one of these days. What runs
  // on past midnight from the day before does not count, so that one night shift
  // does not push every morning out of view. Nor does what is all day.
  const opensAt = Math.min(
    OPENS_AT,
    ...events
      .flatMap((event) => (event.allDay ? [] : [read(event.startAt)]))
      .filter(({ date }) => days.includes(date))
      .map(({ time }) => minutesOf(time)),
  );
  // Only while nobody has scrolled: the events may arrive after the week does.
  useLayoutEffect(() => {
    const box = scroller.current!;
    if (scrolledTo.current !== null && box.scrollTop !== scrolledTo.current) {
      return;
    }
    const day = box.querySelector<HTMLElement>("[data-hours]")!;
    box.scrollTop = (opensAt / 60) * (day.offsetHeight / 24);
    scrolledTo.current = box.scrollTop;
  }, [opensAt, grid]);

  const card = (event: Shown, date: string) => (
    <EventCard
      event={event}
      date={date}
      href={eventHref(event.itemId, "calendar", shown)}
    />
  );
  // What dragging reads of a box: which item it is, and whether it has the
  // lower edge, which only the last part of one with an end has.
  const dragged = (event: Timed, date: string) =>
    grid && {
      "data-item": keyOf(event),
      "data-resizable":
        !saving.has(event.itemId) &&
        event.endAt &&
        date === lastDayOf(read(event.startAt), read(event.endAt))
          ? ""
          : undefined,
      "data-saving": saving.has(event.itemId) ? "" : undefined,
    };

  return (
    <div
      ref={scroller}
      className={grid ? styles.grid : undefined}
      style={{ "--days": days.length, "--most": most } as CSSProperties}
      data-holding={held?.mode}
      onPointerDown={onPointerDown}
      // The browser would drag away the link of a box instead. Of anything
      // else, such as an all-day item, it may.
      onDragStart={(event) => {
        if ((event.target as Element).closest?.("[data-item]")) {
          event.preventDefault();
        }
      }}
    >
      <div className={styles.columns}>
        <div aria-hidden="true">
          {/* Level with the day names, to hide the hours scrolled past. */}
          <div className={styles.corner} data-corner />
          <div className={styles.hours}>
            {HOURS.map((hour) => (
              <span
                key={hour}
                style={{ "--hour-of-day": hour } as CSSProperties}
              >
                {String(hour).padStart(2, "0")}:00
              </span>
            ))}
          </div>
        </div>
        {columns.map(({ date, allDay, slots }) => (
          <div key={date} className={styles.day}>
            <div className={styles.head}>
              <h3 aria-current={date === today ? "date" : undefined}>
                {shortDayName(date)}
              </h3>
              {/* The role is for Safari, which forgets it without markers. */}
              {allDay.length > 0 && (
                <ul
                  role="list"
                  aria-label={`All day, ${dayName(date)}`}
                  className={styles.allDay}
                >
                  {allDay.map((event) => (
                    <li key={keyOf(event)}>{card(event, date)}</li>
                  ))}
                </ul>
              )}
            </div>
            <ul
              role="list"
              aria-label={dayName(date)}
              data-hours
              data-date={date}
            >
              {slots.map(({ event, place, held }) => (
                <li
                  key={keyOf(event)}
                  className={styles.slot}
                  {...dragged(event as Timed, date)}
                  data-held={held ? "" : undefined}
                  style={
                    {
                      "--top": place.top,
                      "--length": place.length,
                      "--column": place.column,
                      "--columns": place.columns,
                    } as CSSProperties
                  }
                >
                  {card(event, date)}
                </li>
              ))}
              {slots.length === 0 && allDay.length === 0 && (
                <li className={styles.none}>No events</li>
              )}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
