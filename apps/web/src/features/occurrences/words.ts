// What an occurrence says about its times. The clock readings are shown exactly
// as the server wrote them: nothing here converts between zones.
import { addDays, shortDayName } from "@/features/dates/dates";
import type { Occurrence } from "./occurrences";

// A date and a clock reading, from "2027-01-04T09:00" with or without the
// seconds and offset that follow in startAt and endAt.
export const read = (reading: string) => ({
  date: reading.slice(0, 10),
  time: reading.slice(11, 16),
});

export const minutesOf = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

// Whether any of the occurrence is on that date. One that ends at midnight is
// not on the day that midnight begins.
export function isOn(occurrence: Occurrence, date: string): boolean {
  const start = read(occurrence.startAt);
  const end = read(occurrence.endAt);
  if (date === start.date) return true;
  return (
    date > start.date &&
    (date < end.date || (date === end.date && end.time !== "00:00"))
  );
}

// "09:00–11:00" for a range within the day given, which may end at the midnight
// after it. Any other range names its dates.
function range(from: string, to: string, day: string): string {
  const start = read(from);
  const end = read(to);
  const within =
    start.date === day &&
    (end.date === day ||
      (end.date === addDays(day, 1) && end.time === "00:00"));
  return within
    ? `${start.time}–${end.time}`
    : `${shortDayName(start.date)} ${start.time} to ${shortDayName(end.date)} ${end.time}`;
}

// The times on this device. An event made in a zone whose clock reads
// differently is followed by its own times, as in
// "11:00–13:00 (09:00–11:00 America/Vancouver)".
export function timesOf(occurrence: Occurrence): string {
  const { startAt, endAt, startLocal, endLocal, timezone } = occurrence;
  const day = read(startAt).date;
  const here = range(startAt, endAt, day);
  // By the clock readings, not the zone names: browsers name some differently.
  if (startAt.slice(0, 16) === startLocal) return here;
  return `${here} (${range(startLocal, endLocal, day)} ${timezone})`;
}
