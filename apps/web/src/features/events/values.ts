// What the fields of an event's form hold, and how it compares with what is
// saved. Dates and times are only ever strings here: nothing converts them.
import {
  type DateAndTime,
  dayName,
  minutesBetween,
  yearOf,
} from "@/features/dates/dates";
import type { Category } from "@/features/categories/categories";
import type { Item, ItemChange } from "./events";

export type Values = {
  title: string;
  start: DateAndTime;
  end: DateAndTime;
  // How long the event is, which a new start keeps. Null while the end is empty
  // or not after the start, when there is no length to keep.
  length: number | null;
  timezone: string;
  categoryId: string;
  location: string;
  description: string;
};

export function lengthOf(start: DateAndTime, end: DateAndTime): number | null {
  const minutes = minutesBetween(start, end);
  return minutes !== null && minutes > 0 ? minutes : null;
}

const split = (local: string): DateAndTime => ({
  date: local.slice(0, 10),
  time: local.slice(11, 16),
});

export const joined = ({ date, time }: DateAndTime) => `${date}T${time}`;

export function valuesOf(item: Item): Values {
  const start = split(item.startLocal);
  const end = split(item.endLocal);
  return {
    title: item.title,
    start,
    end,
    length: lengthOf(start, end),
    timezone: item.timezone,
    categoryId: item.categoryId ?? "",
    location: item.location ?? "",
    description: item.description ?? "",
  };
}

// The three fields that say when go together, as one.
const PARTS = [
  "title",
  "time",
  "categoryId",
  "location",
  "description",
] as const;
export type Part = (typeof PARTS)[number];

export const PART_NAMES: Record<Part, string> = {
  title: "Title",
  time: "When",
  categoryId: "Category",
  location: "Location",
  description: "Description",
};

// What the server would save for it, so that a space at the end is not taken
// for a difference.
function saved(values: Values, part: Part): string {
  if (part === "time") {
    return `${joined(values.start)} ${joined(values.end)} ${values.timezone}`;
  }
  if (part === "categoryId") return values.categoryId;
  return values[part].normalize("NFC").replace(/\r\n?/g, "\n").trim();
}

function asTyped(values: Values, part: Part): string {
  return part === "time" ? saved(values, part) : values[part];
}

// The parts that have been edited, together with any "also" given.
export const editedParts = (from: Values, to: Values, also: Part[] = []) =>
  PARTS.filter(
    (part) => also.includes(part) || asTyped(from, part) !== asTyped(to, part),
  );

// The parts that would be saved differently.
export const differingParts = (one: Values, other: Values) =>
  PARTS.filter((part) => saved(one, part) !== saved(other, part));

// "onto" with the given parts taken from "values".
export function withParts(onto: Values, values: Values, parts: Part[]): Values {
  const result = { ...onto };
  for (const part of parts) {
    if (part === "time") {
      const { start, end, length, timezone } = values;
      Object.assign(result, { start, end, length, timezone });
    } else {
      result[part] = values[part];
    }
  }
  return result;
}

export function changeOf(values: Values, parts: Part[]): ItemChange {
  const change: ItemChange = {};
  for (const part of parts) {
    if (part === "time") {
      change.timezone = values.timezone;
      change.startLocal = joined(values.start);
      change.endLocal = joined(values.end);
    } else if (part === "title") {
      change.title = values.title;
    } else {
      // A null clears it.
      change[part] = values[part] || null;
    }
  }
  return change;
}

const onDay = (date: string) => `${dayName(date)} ${yearOf(date)}`;

export function partWords(
  values: Values,
  part: Part,
  categories: Category[],
): string {
  if (part === "time") {
    const { start, end, timezone } = values;
    const to =
      start.date === end.date ? end.time : `${onDay(end.date)} ${end.time}`;
    return `${onDay(start.date)}, ${start.time} to ${to} (${timezone})`;
  }
  if (part === "categoryId") {
    if (!values.categoryId) return "None";
    const found = categories.find(({ id }) => id === values.categoryId);
    return found?.name ?? "A category that no longer exists";
  }
  return values[part] || "None";
}
