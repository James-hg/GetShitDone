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
