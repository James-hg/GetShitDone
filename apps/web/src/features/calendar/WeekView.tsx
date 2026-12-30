import {
  type CSSProperties,
  type MouseEvent,
  useLayoutEffect,
  useRef,
} from "react";
import { dayName, shortDayName } from "@/features/dates/dates";
import { EventCard } from "@/features/occurrences/EventCard";
import type { Shown } from "@/features/occurrences/useOccurrences";
import { isOn, minutesOf, read } from "@/features/occurrences/words";
import { DAY_MINUTES, placeEvents } from "./placeEvents";
import styles from "./WeekView.module.css";

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const OPENS_AT = 8 * 60;

// The part of an event that falls on one day, in minutes after midnight.
function spanOn(event: Shown, date: string) {
  const start = read(event.startAt);
  const end = read(event.endAt);
  return {
    start: start.date === date ? minutesOf(start.time) : 0,
    end: end.date === date ? minutesOf(end.time) : DAY_MINUTES,
  };
}

// A selected card widens over its neighbors, and may hide one. A second click
// puts it back.
function putBack(event: MouseEvent<HTMLLIElement>) {
  const card = document.activeElement;
  if (!(card instanceof HTMLElement)) return;
  if (!event.currentTarget.contains(card)) return;
  event.preventDefault();
  card.blur();
}

// Seven labelled lists. On a narrow window they follow one another, and on a
// wide one they stand side by side against the hours, each event at its time.
export function WeekView({
  days,
  today,
  events,
}: {
  days: string[];
  today: string;
  events: Shown[];
}) {
  const columns = days.map((date) => {
    const shown = events.filter((event) => isOn(event, date));
    const spans = shown.map((event) => spanOn(event, date));
    const places = placeEvents(spans);
    return {
      date,
      slots: shown.map((event, index) => ({ event, place: places[index]! })),
    };
  });
  // 08:00, or earlier for an event that starts earlier on one of these days.
  // What runs on past midnight from the day before does not count, so that one
  // night shift does not push every morning out of view.
  const opensAt = Math.min(
    OPENS_AT,
    ...events
      .map((event) => read(event.startAt))
      .filter(({ date }) => days.includes(date))
      .map(({ time }) => minutesOf(time)),
  );
  const scroller = useRef<HTMLDivElement>(null);
  const scrolledTo = useRef<number | null>(null);

  // Only while nobody has scrolled: the events may arrive after the week does.
  useLayoutEffect(() => {
    const box = scroller.current!;
    if (scrolledTo.current !== null && box.scrollTop !== scrolledTo.current) {
      return;
    }
    const day = box.querySelector<HTMLElement>("ul")!;
    box.scrollTop = (opensAt / 60) * (day.offsetHeight / 24);
    scrolledTo.current = box.scrollTop;
  }, [opensAt]);

  return (
    <div ref={scroller} className={styles.scroller}>
      <div className={styles.week}>
        <div aria-hidden="true">
          {/* Level with the day names, to hide the hours scrolled past. */}
          <div className={styles.corner} />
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
        {columns.map(({ date, slots }) => (
          <div key={date} className={styles.day}>
            <h3 aria-current={date === today ? "date" : undefined}>
              {shortDayName(date)}
            </h3>
            {/* The role is for Safari, which forgets it without markers. */}
            <ul role="list" aria-label={dayName(date)}>
              {slots.map(({ event, place }) => (
                <li
                  key={`${event.itemId} ${event.occurrenceKey}`}
                  className={styles.slot}
                  onMouseDown={putBack}
                  style={
                    {
                      "--top": place.top,
                      "--length": place.length,
                      "--column": place.column,
                      "--columns": place.columns,
                    } as CSSProperties
                  }
                >
                  <EventCard event={event} date={date} />
                </li>
              ))}
              {slots.length === 0 && <li className={styles.none}>No events</li>}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
