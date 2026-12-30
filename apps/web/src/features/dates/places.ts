// What Calendar shows: a day, a week or a month, and how an address says it.
import {
  addDays,
  dayName,
  isDate,
  mondayOf,
  monthName,
  monthStart,
  readWeek,
  weekName,
  yearOf,
} from "./dates";

export const VIEWS = ["day", "week", "month"] as const;
export type View = (typeof VIEWS)[number];

// "date" is the day, the Monday of the week, or the first of the month.
export type Place = { view: View; date: string };

// The view of that kind which a date is in.
export function placeOn(view: View, date: string): Place {
  if (view === "week") return { view, date: mondayOf(date)! };
  if (view === "month") return { view, date: monthStart(date) };
  return { view, date };
}

// Such as "week=2027-01-04" or "month=2027-01".
export const placeQuery = ({ view, date }: Place) =>
  `${view}=${view === "month" ? date.slice(0, 7) : date}`;

// The one before or after, "by" being -1 or 1.
export function shiftPlace({ view, date }: Place, by: number): Place {
  if (view === "month") return { view, date: monthStart(date, by) };
  return { view, date: addDays(date, view === "week" ? 7 * by : by) };
}

// The first and last day of it. For a month, its own days only.
export function periodOf({ view, date }: Place): [string, string] {
  if (view === "day") return [date, date];
  if (view === "week") return [date, addDays(date, 6)];
  return [date, addDays(monthStart(date, 1), -1)];
}

export function placeTitle({ view, date }: Place): string {
  if (view === "day") return `${dayName(date)} ${yearOf(date)}`;
  return view === "week" ? weekName(date) : monthName(date);
}

// The ones before and after have to be dates too.
function readDay(asked: string) {
  return isDate(asked) &&
    isDate(addDays(asked, -1)) &&
    isDate(addDays(asked, 1))
    ? asked
    : null;
}

function readMonth(asked: string) {
  const first = `${asked}-01`;
  return /^\d{4}-\d{2}$/.test(asked) &&
    isDate(first) &&
    // Room for the weeks it touches, and for the months beside it.
    isDate(addDays(first, -62)) &&
    isDate(addDays(first, 93))
    ? first
    : null;
}

const READ = { day: readDay, week: readWeek, month: readMonth };

// What an address asks for, or null if it names nothing, names more than one
// thing, or cannot be read. Null means this week.
export function readPlace(query: {
  getAll: (name: string) => string[];
}): Place | null {
  const asked = VIEWS.flatMap((view) =>
    query.getAll(view).map((value) => ({ view, value })),
  );
  if (asked.length !== 1) return null;
  const { view, value } = asked[0]!;
  const date = READ[view](value);
  return date ? { view, date } : null;
}
