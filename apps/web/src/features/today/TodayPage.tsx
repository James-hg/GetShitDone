"use client";

import { useRef } from "react";
import { addDays, dayName, yearOf } from "@/features/dates/dates";
import { useDevice } from "@/features/dates/useDevice";
import { AddEventLink } from "@/features/events/AddEventLink";
import { eventHref } from "@/features/events/pages";
import { SavedNotice } from "@/features/events/SavedNotice";
import { LoadFailure } from "@/features/forms/LoadFailure";
import { EventCard } from "@/features/occurrences/EventCard";
import styles from "@/features/occurrences/occurrences.module.css";
import { useOccurrences } from "@/features/occurrences/useOccurrences";
import { allDayFirst } from "@/features/occurrences/words";

export function TodayPage() {
  const { today, zone } = useDevice();
  const { events, isError, error, retry } = useOccurrences(
    today,
    addDays(today, 1),
    zone,
  );
  const headingRef = useRef<HTMLHeadingElement>(null);

  return (
    <>
      <h1 ref={headingRef} tabIndex={-1}>
        Today
      </h1>
      <p>
        <time dateTime={today}>
          {dayName(today)} {yearOf(today)}
        </time>
      </p>
      <AddEventLink from="today" />
      <SavedNotice page="today" />
      {isError && (
        <LoadFailure
          error={error}
          onRetry={() => {
            // The button disappears, so focus moves first.
            headingRef.current?.focus();
            retry();
          }}
        />
      )}
      {!events && !isError && <p>Loading…</p>}
      {events?.length === 0 && !isError && <p>No events today.</p>}
      {events && events.length > 0 && (
        // The role is for Safari, which forgets it on a list without markers.
        <ul role="list" aria-label="Today's events" className={styles.list}>
          {allDayFirst(events).map((event) => (
            <li key={`${event.itemId} ${event.occurrenceKey}`}>
              <EventCard
                event={event}
                date={today}
                href={eventHref(event.itemId, "today")}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
