import Link from "next/link";
import { dayName } from "@/features/dates/dates";
import { KIND_NAMES } from "@/features/kinds/kinds";
import styles from "./occurrences.module.css";
import { textColorOn } from "./textColor";
import type { Shown } from "./useOccurrences";
import { timesOf } from "./words";

// How an item is read out on one date: its kind, day, times, category and
// location. An event's kind goes without saying.
export const summaryOf = (event: Shown, date: string) =>
  [
    event.title,
    event.type === "EVENT" ? null : KIND_NAMES[event.type],
    dayName(date),
    timesOf(event),
    event.category?.name,
    event.location,
  ]
    .filter(Boolean)
    .join(", ");

// One item, as shown on one date: a link to its own page.
export function EventCard({
  event,
  date,
  href,
}: {
  event: Shown;
  date: string;
  href: string;
}) {
  const times = timesOf(event);
  const { category, location } = event;
  const kind = event.type === "EVENT" ? null : KIND_NAMES[event.type];
  const summary = summaryOf(event, date);
  return (
    <Link
      href={href}
      className={styles.card}
      // Safari would otherwise pass over a link on Tab.
      tabIndex={0}
      aria-label={summary}
      // For a mouse, over a box too small to show it all.
      title={summary}
      style={
        category && {
          backgroundColor: category.color,
          color: textColorOn(category.color),
        }
      }
    >
      {/* Kept together, to stay in view while a tall box scrolls. The kind and
          times come second, so that a short box still says them: the grid gives
          every other line only one row. */}
      <span className={styles.words}>
        <strong>{event.title}</strong>
        <span>{kind ? `${kind} · ${times}` : times}</span>
        {category && <span>{category.name}</span>}
        {location && <span>{location}</span>}
      </span>
    </Link>
  );
}
