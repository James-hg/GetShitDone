// The pages an item can be added or opened from. The address of the form
// carries one of these words, and for Calendar what it was showing, never an
// address to return to.
import { type Place, placeQuery } from "@/features/dates/places";

export type Origin = "today" | "calendar";

export const originOf = (word: string | null): Origin =>
  word === "calendar" ? "calendar" : "today";

const address = (path: string, from: Origin, shown?: Place | null) =>
  `${path}?from=${from}${shown ? `&${placeQuery(shown)}` : ""}`;

// From a week, the new item's own week is opened afterwards, so it is not
// carried.
export const addEventHref = (from: Origin, shown?: Place) =>
  address("/events/new", from, shown?.view === "week" ? null : shown);

// An item's own page, which returns to where it was opened from.
export const eventHref = (id: string, from: Origin, shown?: Place) =>
  address(`/events/${id}`, from, shown);

export function returnHref(from: Origin, shown: Place | null): string {
  if (from === "today") return "/";
  return shown ? `/calendar?${placeQuery(shown)}` : "/calendar";
}
