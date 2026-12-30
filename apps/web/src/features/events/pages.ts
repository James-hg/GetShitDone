// The pages an event can be added from. The address of the form carries one of
// these words, never an address to return to.
export type Origin = "today" | "calendar";

export const originOf = (word: string | null): Origin =>
  word === "calendar" ? "calendar" : "today";

export const addEventHref = (from: Origin) => `/events/new?from=${from}`;

// Calendar opens on the week of the event.
export function returnHref(from: Origin, week: string | null): string {
  if (from === "today") return "/";
  return week ? `/calendar?week=${week}` : "/calendar";
}
