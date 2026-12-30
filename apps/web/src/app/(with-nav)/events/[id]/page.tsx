import type { Metadata } from "next";
import { EventPage } from "@/features/events/EventPage";

// Fixed words: an event's title is private.
export const metadata: Metadata = { title: "Event" };

export default function Page() {
  return <EventPage />;
}
