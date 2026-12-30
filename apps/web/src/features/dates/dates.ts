// Dates and clock readings as the person typed them. All arithmetic is done in
// UTC, which has no clock changes, so no zone can shift a result. Nothing here
// converts between zones.

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

export type DateAndTime = { date: string; time: string };

// Minutes since 1970 of a reading such as 2027-01-04T09:00, or null if it is
// not a complete one.
function toMinutes(reading: string): number | null {
  const parts = DATE_TIME.exec(reading);
  if (!parts) return null;
  const [, year, month, day, hour, minute] = parts.map(Number);
  const at = new Date(0);
  // Unlike Date.UTC, this does not read the year 27 as 1927.
  at.setUTCFullYear(year!, month! - 1, day);
  at.setUTCHours(hour!, minute);
  return at.getTime() / 60_000;
}

function fromMinutes(minutes: number): string {
  return new Date(minutes * 60_000).toISOString().slice(0, 16);
}

const join = ({ date, time }: DateAndTime) => `${date}T${time}`;

function split(reading: string): DateAndTime {
  const [date = "", time = ""] = reading.split("T");
  return { date, time };
}

export function isDate(text: string): boolean {
  if (!DATE.test(text)) return false;
  const minutes = toMinutes(`${text}T00:00`);
  // 30 February would have come back as a day in March.
  return minutes !== null && fromMinutes(minutes).startsWith(text);
}

// The minutes from one to the other, or null unless both are complete.
export function minutesBetween(
  from: DateAndTime,
  to: DateAndTime,
): number | null {
  const start = toMinutes(join(from));
  const end = toMinutes(join(to));
  return start === null || end === null ? null : end - start;
}

export function addMinutes(
  from: DateAndTime,
  minutes: number,
): DateAndTime | null {
  const start = toMinutes(join(from));
  return start === null ? null : split(fromMinutes(start + minutes));
}

const two = (value: number) => String(value).padStart(2, "0");

// The next full hour on this device's clock, and one hour after it. A date that
// was asked for is kept. Without one, the hour after 23:00 is on tomorrow.
export function startingTimes(now: Date, asked: string | null) {
  const today = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  const hour = now.getHours() + 1;
  const start =
    asked && isDate(asked)
      ? { date: asked, time: `${two(hour % 24)}:00` }
      : addMinutes({ date: today, time: "00:00" }, hour * 60)!;
  return { start, end: addMinutes(start, 60)! };
}

// The Monday on or before a date, which is how a week is named. Null unless the
// date is a real one.
export function mondayOf(date: string): string | null {
  if (!isDate(date)) return null;
  const minutes = toMinutes(`${date}T00:00`)!;
  const daysAfterMonday = (new Date(minutes * 60_000).getUTCDay() + 6) % 7;
  return fromMinutes(minutes - daysAfterMonday * 24 * 60).slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return fromMinutes(toMinutes(`${date}T00:00`)! + days * 24 * 60).slice(0, 10);
}

// The seven days of the week that a Monday starts.
export const weekOf = (monday: string) =>
  [0, 1, 2, 3, 4, 5, 6].map((days) => addDays(monday, days));

// The Monday of the week asked for in an address, or null if it names none. The
// weeks before and after it have to be dates too.
export function readWeek(asked: string | null): string | null {
  const monday = asked === null ? null : mondayOf(asked);
  return monday && isDate(addDays(monday, -7)) && isDate(addDays(monday, 14))
    ? monday
    : null;
}

// Written out here rather than by Intl, so that no zone or locale of the
// device can change what a date is called.
const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function partsOf(date: string) {
  const at = new Date(toMinutes(`${date}T00:00`)! * 60_000);
  return {
    weekday: WEEKDAYS[at.getUTCDay()]!,
    day: at.getUTCDate(),
    month: MONTHS[at.getUTCMonth()]!,
    year: at.getUTCFullYear(),
  };
}

// Such as "Monday 4 January".
export function dayName(date: string): string {
  const { weekday, day, month } = partsOf(date);
  return `${weekday} ${day} ${month}`;
}

// Such as "Mon 4 Jan".
export function shortDayName(date: string): string {
  const { weekday, day, month } = partsOf(date);
  return `${weekday.slice(0, 3)} ${day} ${month.slice(0, 3)}`;
}

export const yearOf = (date: string) => partsOf(date).year;

// Such as "January 2027".
export function monthName(date: string): string {
  const { month, year } = partsOf(date);
  return `${month} ${year}`;
}

// The first day of the month that a date is in, moved by so many months.
export function monthStart(date: string, months = 0): string {
  const total =
    Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1 + months;
  const year = String(Math.floor(total / 12)).padStart(4, "0");
  return `${year}-${two((total % 12) + 1)}-01`;
}

// Every day of the whole weeks, from Monday, that a month touches: 28, 35 or 42.
export function monthDays(first: string): string[] {
  const end = monthStart(first, 1);
  const days = [];
  for (
    let day = mondayOf(first)!;
    day < end || days.length % 7 !== 0;
    day = addDays(day, 1)
  ) {
    days.push(day);
  }
  return days;
}

// Such as "4 to 10 January 2027", naming the month and year of the first day
// only where they differ from those of the last.
export function weekName(monday: string): string {
  const first = partsOf(monday);
  const last = partsOf(addDays(monday, 6));
  const from = [
    first.day,
    ...(first.month === last.month ? [] : [first.month]),
    ...(first.year === last.year ? [] : [first.year]),
  ].join(" ");
  return `${from} to ${last.day} ${last.month} ${last.year}`;
}
