// The arithmetic of dragging. It is all clock readings: the same minutes are
// added to what the grid shows and to the item's own, so nothing is converted.
import { addMinutes, minutesBetween } from "@/features/dates/dates";
import type { Shown } from "@/features/occurrences/useOccurrences";
import { minutesOf, read } from "@/features/occurrences/words";
import { DAY_MINUTES } from "./placeEvents";

// Where an item can be dropped, counted from the grid.
export const STEP = 15;

export type Timed = Extract<Shown, { allDay: false }>;

// When an item is: on this device, and on its own clock. A reminder has no end.
export type Times = Pick<
  Timed,
  "startAt" | "endAt" | "startLocal" | "endLocal"
>;

export const keyOf = (event: Shown) => `${event.itemId} ${event.occurrenceKey}`;

const clamp = (value: number, least: number, most: number) =>
  Math.min(Math.max(value, least), most);

const snapped = (minutes: number) => Math.round(minutes / STEP) * STEP;

// From the midnight that a date begins with.
const minutesFrom = (date: string, reading: string) =>
  minutesBetween({ date, time: "00:00" }, read(reading))!;

// How many minutes a move takes an item. "grabbed" is the date of the part that
// was taken hold of, "days" how many days it was carried across, and "minutes"
// how far down it was.
export function moveBy(
  startAt: string,
  grabbed: string,
  days: number,
  minutes: number,
): number {
  let by = 0;
  // Less than half a step is not a change of time: one that starts at 09:10
  // keeps it when it is only carried to another day.
  if (Math.abs(minutes) >= STEP / 2) {
    const time = minutesOf(read(startAt).time);
    by = snapped(time + minutes) - time;
    // Taken by its first part, it starts on the day that it is carried to.
    const start = minutesFrom(grabbed, startAt);
    if (start >= 0) by = clamp(start + by, 0, DAY_MINUTES - STEP) - start;
  }
  return days * DAY_MINUTES + by;
}

// How many minutes later an item ends once its lower edge is dragged. It ends
// on a step of the grid, and at least one step after it starts.
export function resizeBy(
  startAt: string,
  endAt: string,
  grabbed: string,
  days: number,
  minutes: number,
): number {
  if (days === 0 && Math.abs(minutes) < STEP / 2) return 0;
  // 24:00, not 00:00, of one that ends as the next day begins.
  const end = minutesFrom(grabbed, endAt);
  const to = clamp(snapped(end + minutes), 0, DAY_MINUTES) + days * DAY_MINUTES;
  return Math.max(to, minutesFrom(grabbed, startAt) + STEP) - end;
}

// Keeps what follows the minutes, such as seconds and an offset.
function later(reading: string, minutes: number): string {
  const { date, time } = addMinutes(read(reading), minutes)!;
  return `${date}T${time}${reading.slice(16)}`;
}

// The times of an item moved, or given another end.
export function changed(
  item: Times,
  mode: "move" | "resize",
  by: number,
): Times {
  const start = mode === "move" ? by : 0;
  return {
    startAt: later(item.startAt, start),
    startLocal: later(item.startLocal, start),
    endAt: item.endAt && later(item.endAt, by),
    endLocal: item.endLocal && later(item.endLocal, by),
  };
}
