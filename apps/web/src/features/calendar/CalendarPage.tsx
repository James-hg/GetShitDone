"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import {
  addDays,
  mondayOf,
  readWeek,
  weekName,
  weekOf,
} from "@/features/dates/dates";
import { useDevice } from "@/features/dates/useDevice";
import { AddEventLink } from "@/features/events/AddEventLink";
import { SavedNotice } from "@/features/events/SavedNotice";
import { LoadFailure } from "@/features/forms/LoadFailure";
import { useOccurrences } from "@/features/occurrences/useOccurrences";
import styles from "./CalendarPage.module.css";
import { WeekView } from "./WeekView";

const weekHref = (monday: string) => `/calendar?week=${monday}`;

export function CalendarPage() {
  const { today, zone } = useDevice();
  const asked = useSearchParams().get("week");
  const chosen = readWeek(asked);
  // Without a week in the address, this one, which changes when the date does.
  const monday = chosen ?? mondayOf(today)!;
  const { events, isError, error, retry } = useOccurrences(
    monday,
    addDays(monday, 7),
    zone,
  );
  const router = useRouter();
  const headingRef = useRef<HTMLHeadingElement>(null);

  // The address says what is shown: the week's Monday, or nothing.
  useEffect(() => {
    if (asked !== null && asked !== chosen) {
      router.replace(chosen ? weekHref(chosen) : "/calendar", {
        scroll: false,
      });
    }
  }, [asked, chosen, router]);

  return (
    <>
      <h1 ref={headingRef} tabIndex={-1}>
        Calendar
      </h1>
      <AddEventLink from="calendar" />
      <SavedNotice page="calendar" />
      <nav aria-label="Week" className={styles.weeks}>
        <Link href={weekHref(addDays(monday, -7))}>Previous week</Link>
        <Link href="/calendar">This week</Link>
        <Link href={weekHref(addDays(monday, 7))}>Next week</Link>
      </nav>
      {/* Read out when another week is chosen. */}
      <h2 aria-live="polite">{weekName(monday)}</h2>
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
      {events?.length === 0 && !isError && <p>No events this week.</p>}
      {events && (
        // A new one for each week, which opens at the right hour.
        <WeekView
          key={monday}
          days={weekOf(monday)}
          today={today}
          events={events}
        />
      )}
    </>
  );
}
