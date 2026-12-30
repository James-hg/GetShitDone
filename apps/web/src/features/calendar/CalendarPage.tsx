"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { RequestFailed } from "@/api/problem";
import { addDays, monthDays, weekOf } from "@/features/dates/dates";
import {
  periodOf,
  placeOn,
  placeQuery,
  placeTitle,
  readPlace,
  shiftPlace,
  type View,
  VIEWS,
} from "@/features/dates/places";
import { useDevice } from "@/features/dates/useDevice";
import { AddEventLink } from "@/features/events/AddEventLink";
import { returnHref } from "@/features/events/pages";
import { SavedNotice } from "@/features/events/SavedNotice";
import { LoadFailure } from "@/features/forms/LoadFailure";
import { useOccurrences } from "@/features/occurrences/useOccurrences";
import styles from "./CalendarPage.module.css";
import { HourGrid } from "./HourGrid";
import { MonthView } from "./MonthView";

const WORDS = {
  day: {
    name: "Day",
    previous: "Previous day",
    current: "Today",
    next: "Next day",
    none: "No events on this day.",
    // And the view with less in it, if there is one.
    tooMany: "There are too many items on this day to show.",
    smaller: null,
  },
  week: {
    name: "Week",
    previous: "Previous week",
    current: "This week",
    next: "Next week",
    none: "No events this week.",
    tooMany: "There are too many items to show a whole week. Try Day.",
    smaller: "day",
  },
  month: {
    name: "Month",
    previous: "Previous month",
    current: "This month",
    next: "Next month",
    none: "No events this month.",
    tooMany: "There are too many items to show a whole month. Try Week.",
    smaller: "week",
  },
} as const;

export function CalendarPage() {
  const { today, zone } = useDevice();
  const params = useSearchParams();
  const asked = readPlace(params);
  // Without one in the address, this week, which changes when the date does.
  const thisWeek = placeOn("week", today);
  const shown = asked ?? thisWeek;
  const words = WORDS[shown.view];
  const days =
    shown.view === "month"
      ? monthDays(shown.date)
      : shown.view === "week"
        ? weekOf(shown.date)
        : [shown.date];
  const { events, isError, error, retry } = useOccurrences(
    days[0]!,
    addDays(days.at(-1)!, 1),
    zone,
  );
  const router = useRouter();
  const headingRef = useRef<HTMLHeadingElement>(null);

  // The address says what is shown: one day, week or month, or nothing.
  const written = VIEWS.flatMap((view) =>
    params.getAll(view).map((value) => `${view}=${value}`),
  ).join("&");
  const canonical = asked ? placeQuery(asked) : "";
  useEffect(() => {
    if (written !== canonical) {
      router.replace(canonical ? `/calendar?${canonical}` : "/calendar", {
        scroll: false,
      });
    }
  }, [written, canonical, router]);

  // Another view keeps the place: today if it is in view, and otherwise the
  // first day, which for a month is the first of the month.
  const [first, last] = periodOf(shown);
  const anchor = today >= first && today <= last ? today : first;
  function viewHref(view: View) {
    if (view === shown.view) return returnHref("calendar", asked);
    const place = placeOn(view, anchor);
    const bare = view === "week" && place.date === thisWeek.date;
    return returnHref("calendar", bare ? null : place);
  }

  const tooMany =
    error instanceof RequestFailed && error.code === "TOO_MANY_RESULTS";

  // The button disappears, so focus moves first.
  function again() {
    headingRef.current?.focus();
    retry();
  }

  return (
    <>
      <h1 ref={headingRef} tabIndex={-1}>
        Calendar
      </h1>
      <AddEventLink from="calendar" shown={shown} />
      <SavedNotice page="calendar" />
      <nav aria-label="View" className={`${styles.links} ${styles.views}`}>
        {VIEWS.map((view) => (
          <Link
            key={view}
            href={viewHref(view)}
            aria-current={view === shown.view ? "page" : undefined}
          >
            {WORDS[view].name}
          </Link>
        ))}
      </nav>
      <nav aria-label={words.name} className={styles.links}>
        <Link href={returnHref("calendar", shiftPlace(shown, -1))}>
          {words.previous}
        </Link>
        <Link
          href={returnHref(
            "calendar",
            shown.view === "week" ? null : placeOn(shown.view, today),
          )}
        >
          {words.current}
        </Link>
        <Link href={returnHref("calendar", shiftPlace(shown, 1))}>
          {words.next}
        </Link>
      </nav>
      {/* Read out when another one is chosen. */}
      <h2 id="period" aria-live="polite">
        {placeTitle(shown)}
      </h2>
      {isError &&
        (tooMany ? (
          <>
            <p role="alert">
              {words.tooMany}{" "}
              {words.smaller && (
                <Link href={viewHref(words.smaller)}>
                  Show {WORDS[words.smaller].name.toLowerCase()}
                </Link>
              )}
            </p>
            <button type="button" onClick={again}>
              Try again
            </button>
          </>
        ) : (
          <LoadFailure error={error} onRetry={again} />
        ))}
      {!events && !isError && <p>Loading…</p>}
      {events?.length === 0 && !isError && <p>{words.none}</p>}
      {events &&
        (shown.view === "month" ? (
          <MonthView
            key={shown.date}
            shown={shown}
            today={today}
            events={events}
          />
        ) : (
          // A new one for each day or week, which opens at the right hour.
          <HourGrid
            key={placeQuery(shown)}
            days={days}
            today={today}
            events={events}
            shown={shown}
          />
        ))}
    </>
  );
}
