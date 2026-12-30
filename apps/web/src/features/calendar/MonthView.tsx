import Link from "next/link";
import type { CSSProperties } from "react";
import { dayName, monthDays, weekOf } from "@/features/dates/dates";
import { type Place, placeQuery } from "@/features/dates/places";
import { useWide } from "@/features/dates/useWide";
import { eventHref } from "@/features/events/pages";
import { summaryOf } from "@/features/occurrences/EventCard";
import { textColorOn } from "@/features/occurrences/textColor";
import type { Shown } from "@/features/occurrences/useOccurrences";
import { allDayFirst, isOn } from "@/features/occurrences/words";
import styles from "./MonthView.module.css";

// How many titles a day shows on a wide window, and dots on a narrow one.
const SHOWN = 3;

const counted = (count: number) =>
  count === 0 ? "no items" : count === 1 ? "1 item" : `${count} items`;

const dayHref = (date: string) =>
  `/calendar?${placeQuery({ view: "day", date })}`;

// A table of whole weeks from Monday, so that a screen reader has the weekdays
// as its headings. A wide window shows titles, and a narrow one makes each day
// a single link with dots.
export function MonthView({
  shown,
  today,
  events,
}: {
  shown: Place;
  today: string;
  events: Shown[];
}) {
  const wide = useWide();
  const days = monthDays(shown.date);
  const weeks = [];
  for (let at = 0; at < days.length; at += 7) {
    weeks.push(days.slice(at, at + 7));
  }
  const month = shown.date.slice(0, 7);

  function narrowDay(date: string, items: Shown[]) {
    return (
      <Link
        href={dayHref(date)}
        className={styles.wholeDay}
        // Safari would otherwise pass over a link on Tab.
        tabIndex={0}
        aria-current={date === today ? "date" : undefined}
        aria-label={`${dayName(date)}, ${counted(items.length)}`}
      >
        <span className={styles.number}>{Number(date.slice(8))}</span>
        <span className={styles.dots}>
          {items.slice(0, SHOWN).map((event) => (
            <span
              key={`${event.itemId} ${event.occurrenceKey}`}
              className={styles.dot}
              style={{ "--color": event.category?.color } as CSSProperties}
            />
          ))}
        </span>
      </Link>
    );
  }

  function wideDay(date: string, items: Shown[]) {
    const more = items.length - SHOWN;
    return (
      <>
        <Link
          href={dayHref(date)}
          className={styles.dayLink}
          tabIndex={0}
          aria-current={date === today ? "date" : undefined}
          aria-label={dayName(date)}
        >
          <span className={styles.number}>{Number(date.slice(8))}</span>
        </Link>
        {items.length > 0 && (
          // The role is for Safari, which forgets it without markers.
          <ul role="list" className={styles.items}>
            {items.slice(0, SHOWN).map((event) => {
              const summary = summaryOf(event, date);
              const color = event.category?.color;
              return (
                <li key={`${event.itemId} ${event.occurrenceKey}`}>
                  <Link
                    href={eventHref(event.itemId, "calendar", shown)}
                    className={styles.item}
                    tabIndex={0}
                    aria-label={summary}
                    title={summary}
                    style={
                      color
                        ? { backgroundColor: color, color: textColorOn(color) }
                        : undefined
                    }
                  >
                    {event.title}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {more > 0 && (
          <Link
            href={dayHref(date)}
            className={styles.more}
            tabIndex={0}
            aria-label={`${more} more on ${dayName(date)}`}
          >
            {more} more
          </Link>
        )}
      </>
    );
  }

  return (
    <table className={styles.month} aria-labelledby="period">
      <thead>
        <tr>
          {weekOf(days[0]!).map((date) => {
            const name = dayName(date).split(" ")[0]!;
            return (
              <th key={date} scope="col" aria-label={name}>
                {name.slice(0, 3)}
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody>
        {weeks.map((week) => (
          <tr key={week[0]}>
            {week.map((date) => {
              const items = allDayFirst(
                events.filter((event) => isOn(event, date)),
              );
              return (
                <td
                  key={date}
                  className={
                    date.startsWith(month) ? undefined : styles.outside
                  }
                >
                  {wide ? wideDay(date, items) : narrowDay(date, items)}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
