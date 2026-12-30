import Link from "next/link";
import { dayName } from "@/features/dates/dates";
import styles from "./occurrences.module.css";
import { textColorOn } from "./textColor";
import type { Shown } from "./useOccurrences";
import { timesOf } from "./words";

// One event, as shown on one date: a link to its own page, read out with its
// day, times, category and location.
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
  const summary = [event.title, dayName(date), times, category?.name, location]
    .filter(Boolean)
    .join(", ");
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
      {/* Kept together, to stay in view while a tall box scrolls. The times
          come second: the grid gives every other line only one row. */}
      <span className={styles.words}>
        <strong>{event.title}</strong>
        <span>{times}</span>
        {category && <span>{category.name}</span>}
        {location && <span>{location}</span>}
      </span>
    </Link>
  );
}
