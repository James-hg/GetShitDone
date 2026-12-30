// What says when an item is, as the form holds it. The form keeps what was
// typed for every kind, so that switching back brings it back. Dates and times
// are only ever strings here: nothing converts them.
import {
  addDays,
  addMinutes,
  type DateAndTime,
  isDate,
  minutesBetween,
} from "@/features/dates/dates";
import { canBeAllDay } from "@/features/kinds/kinds";
import type { Values } from "./values";

// Of an item that was all-day, once it is given times.
export const USUAL_START = "09:00";
export const USUAL_END = "10:00";

export const joined = ({ date, time }: DateAndTime) => `${date}T${time}`;

export function lengthOf(start: DateAndTime, end: DateAndTime): number | null {
  const minutes = minutesBetween(start, end);
  return minutes !== null && minutes > 0 ? minutes : null;
}

// The days from the first to the last, or null if they are not in that order.
export function spanOf(first: string, last: string): number | null {
  const minutes = minutesBetween(
    { date: first, time: "00:00" },
    { date: last, time: "00:00" },
  );
  return minutes !== null && minutes >= 0 ? minutes / (24 * 60) : null;
}

// Leaves what is not a whole date as it is, for the server to refuse.
const shift = (date: string, days: number) =>
  isDate(date) ? addDays(date, days) : date;

export const isAllDay = (values: Values) =>
  values.allDay && canBeAllDay(values.type);

// The last day that a start and an end cover. A day that is only touched at
// its midnight is not one of them.
export function lastDayOf(start: DateAndTime, end: DateAndTime): string {
  if (!end.date || end.date < start.date) return start.date;
  return end.time === "00:00" && end.date > start.date
    ? shift(end.date, -1)
    : end.date;
}

function toDays(values: Values): Values {
  const firstDay = values.start.date;
  const lastDay = lastDayOf(values.start, values.end);
  return { ...values, firstDay, lastDay, days: spanOf(firstDay, lastDay) };
}

// The days stay as they are, and the times of day with them. If the days have
// not been edited, the start and end come back exactly.
function toTimes(values: Values): Values {
  const { start, end, firstDay, lastDay } = values;
  if (firstDay === start.date && lastDay === lastDayOf(start, end)) {
    return values;
  }
  const next = {
    start: { ...start, date: firstDay },
    end: {
      ...end,
      date: end.time === "00:00" ? shift(lastDay, 1) : lastDay,
    },
  };
  return { ...values, ...next, length: lengthOf(next.start, next.end) };
}

// Another kind, or "All day" ticked or cleared.
export function switched(
  values: Values,
  change: Partial<Pick<Values, "type" | "allDay">>,
): Values {
  const next = { ...values, ...change };
  if (isAllDay(values) === isAllDay(next)) return next;
  return isAllDay(next) ? toDays(next) : toTimes(next);
}

export function changeTimes(
  values: Values,
  side: "start" | "end",
  value: DateAndTime,
): Values {
  if (side === "start") {
    const end =
      values.length === null ? null : addMinutes(value, values.length);
    return { ...values, start: value, end: end ?? values.end };
  }
  return { ...values, end: value, length: lengthOf(values.start, value) };
}

// Moving the first day keeps the number of days.
export function changeDays(
  values: Values,
  side: "first" | "last",
  date: string,
): Values {
  if (side === "first") {
    const lastDay =
      values.days !== null && isDate(date)
        ? addDays(date, values.days)
        : values.lastDay;
    return { ...values, firstDay: date, lastDay };
  }
  return { ...values, lastDay: date, days: spanOf(values.firstDay, date) };
}

// Moving a start can put it back before an end that was left behind. That
// length counts only once the field is left: a half typed year is not one.
export function settle(values: Values): Values {
  return {
    ...values,
    length: values.length ?? lengthOf(values.start, values.end),
    days: values.days ?? spanOf(values.firstDay, values.lastDay),
  };
}

// The fields that say when, as the API takes them for this kind.
export function whenOf(values: Values) {
  if (isAllDay(values)) {
    const { firstDay, lastDay, type } = values;
    return {
      allDay: true,
      startDate: firstDay,
      // The day after the last one. A reminder is one day.
      endDate: shift(type === "REMINDER" ? firstDay : lastDay, 1),
    };
  }
  const { timezone, start, end, type } = values;
  return type === "REMINDER"
    ? { timezone, startLocal: joined(start) }
    : { timezone, startLocal: joined(start), endLocal: joined(end) };
}
