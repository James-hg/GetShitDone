"use client";

import { AddEventLink } from "@/features/events/AddEventLink";
import { SavedNotice } from "@/features/events/SavedNotice";

export function TodayPage() {
  return (
    <>
      <h1>Today</h1>
      <AddEventLink from="today" />
      <SavedNotice page="today" />
    </>
  );
}
