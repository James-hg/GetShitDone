import { dayName } from "@/features/dates/dates";
import styles from "./occurrences.module.css";
import { textColorOn } from "./textColor";
import type { Shown } from "./useOccurrences";
import { timesOf } from "./words";

// One event, as shown on one date. It can be reached by keyboard, and is then
// read out with its day, times and category.
export function EventCard({ event, date }: { event: Shown; date: string }) {
  const times = timesOf(event);
  const { category } = event;
  const summary = [event.title, dayName(date), times, category?.name]
    .filter(Boolean)
    .join(", ");
  return (
    <article
      className={styles.card}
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
      {/* Kept together, to stay in view while a tall box scrolls. */}
      <span className={styles.words}>
        <strong>{event.title}</strong>
        <span>{times}</span>
        {category && <span>{category.name}</span>}
      </span>
    </article>
  );
}
