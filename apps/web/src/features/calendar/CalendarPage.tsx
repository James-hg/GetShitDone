"use client";

import { AddEventLink } from "@/features/events/AddEventLink";
import { SavedNotice } from "@/features/events/SavedNotice";

export function CalendarPage() {
  return (
    <>
      <h1>Calendar</h1>
      <AddEventLink from="calendar" />
      <SavedNotice page="calendar" />
    </>
  );
}
