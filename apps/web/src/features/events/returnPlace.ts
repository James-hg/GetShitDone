// Where in Calendar to return to after an item has been saved.
import { addDays } from "@/features/dates/dates";
import { periodOf, type Place, placeOn } from "@/features/dates/places";
import {
  listOccurrences,
  type Occurrence,
} from "@/features/occurrences/occurrences";
import { read } from "@/features/occurrences/words";
import type { Item } from "./events";
import { lastDayOf } from "./when";

export type Saved = Pick<
  Item,
  | "id"
  | "allDay"
  | "startDate"
  | "endDate"
  | "timezone"
  | "startLocal"
  | "endLocal"
>;

const WHEN = [
  "allDay",
  "startDate",
  "endDate",
  "timezone",
  "startLocal",
  "endLocal",
] as const;

export const sameWhen = (one: Saved, other: Saved) =>
  WHEN.every((field) => one[field] === other[field]);

// The first and last day that readings cover. A reminder has no end.
function daysBetween(start: string, end: string | null): [string, string] {
  const from = read(start);
  return [from.date, end ? lastDayOf(from, read(end)) : from.date];
}

// The days it is on in this device's calendar. The browser converts no zones,
// so for one from another zone the server is asked.
export async function daysOf(
  item: Saved,
  zone: string,
): Promise<[string, string]> {
  if (item.allDay) return [item.startDate!, addDays(item.endDate!, -1)];
  const own = daysBetween(item.startLocal!, item.endLocal);
  if (item.timezone === zone) return own;
  let found: Occurrence | undefined;
  try {
    // No two zones are more than a day and a little apart.
    const around = await listOccurrences(
      addDays(own[0], -2),
      addDays(own[0], 3),
      zone,
    );
    found = around.find(({ itemId }) => itemId === item.id);
  } catch {
    // Its own day is near enough, when the server cannot be asked.
  }
  return found && !found.allDay ? daysBetween(found.startAt, found.endAt) : own;
}

// The view that was shown if the item is still in it, and otherwise the view of
// the same kind that its first day is in. Without one, its week.
export async function returnPlace(
  shown: Place | null,
  item: Saved,
  zone: string,
): Promise<Place> {
  const [first, last] = await daysOf(item, zone);
  if (shown) {
    const [from, to] = periodOf(shown);
    if (first <= to && last >= from) return shown;
  }
  return placeOn(shown?.view ?? "week", first);
}
