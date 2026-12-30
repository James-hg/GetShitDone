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
// not on the day that midnight begins. All-day dates are the same everywhere,
// and "endDate" is the day after the last one.
export function isOn(occurrence: Occurrence, date: string): boolean {
  if (occurrence.allDay) {
    return date >= occurrence.startDate && date < occurrence.endDate;
  }
  const start = read(occurrence.startAt);
  if (date === start.date) return true;
  if (!occurrence.endAt) return false;
  const end = read(occurrence.endAt);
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

// "09:00" on the day given, and otherwise with its date.
function moment(reading: string, day: string): string {
  const { date, time } = read(reading);
  return date === day ? time : `${shortDayName(date)} ${time}`;
}

// The times on this device. One made in a zone whose clock reads differently is
// followed by its own times, as in
// "11:00–13:00 (09:00–11:00 America/Vancouver)". All-day dates are said as
// they are.
export function timesOf(occurrence: Occurrence): string {
  if (occurrence.allDay) {
    const { startDate, endDate } = occurrence;
    const last = addDays(endDate, -1);
    return last === startDate
      ? "All day"
      : `All day, ${shortDayName(startDate)} to ${shortDayName(last)}`;
  }
  const { startAt, endAt, startLocal, endLocal, timezone } = occurrence;
  const day = read(startAt).date;
  // A reminder has one time.
  const words = (from: string, to: string | null) =>
    to ? range(from, to, day) : moment(from, day);
  const here = words(startAt, endAt);
  // By the clock readings, not the zone names: browsers name some differently.
  if (startAt.slice(0, 16) === startLocal) return here;
  return `${here} (${words(startLocal, endLocal)} ${timezone})`;
}

// Each day lists its all-day items before the rest, which keep their order.
export const allDayFirst = <T extends Occurrence>(occurrences: T[]) =>
  [...occurrences].sort((a, b) => Number(b.allDay) - Number(a.allDay));
