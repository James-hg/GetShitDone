// What the fields of an item's form hold, and how it compares with what is
// saved.
import {
  addDays,
  addMinutes,
  type DateAndTime,
  dayName,
  yearOf,
} from "@/features/dates/dates";
import type { Category } from "@/features/categories/categories";
import { canBeAllDay, type Kind, KIND_NAMES } from "@/features/kinds/kinds";
import type { Item, ItemChange } from "./events";
import {
  isAllDay,
  lastDayOf,
  spanOf,
  switched,
  USUAL_END,
  USUAL_START,
  whenOf,
  lengthOf,
} from "./when";

export type Values = {
  type: Kind;
  title: string;
  // Ticked by the person. A kind that cannot be all-day takes no notice.
  allDay: boolean;
  // With times.
  start: DateAndTime;
  end: DateAndTime;
  // How long it is, which a new start keeps. Null while the end is empty or not
  // after the start, when there is no length to keep.
  length: number | null;
  timezone: string;
  // All-day. The last day is part of it.
  firstDay: string;
  lastDay: string;
  days: number | null;
  categoryId: string;
  location: string;
  description: string;
};

const split = (local: string): DateAndTime => ({
  date: local.slice(0, 10),
  time: local.slice(11, 16),
});

// "zone" is for an item that has none, once it is given times.
export function valuesOf(item: Item, zone: string): Values {
  let start: DateAndTime;
  let end: DateAndTime;
  if (item.allDay) {
    start = { date: item.startDate, time: USUAL_START };
    end = { date: addDays(item.endDate, -1), time: USUAL_END };
  } else {
    start = split(item.startLocal);
    // A reminder has no end. This one is for if it becomes something with one.
    end = item.endLocal ? split(item.endLocal) : addMinutes(start, 60)!;
  }
  const firstDay = start.date;
  const lastDay = item.allDay ? end.date : lastDayOf(start, end);
  return {
    type: item.type,
    title: item.title,
    allDay: item.allDay,
    start,
    end,
    length: lengthOf(start, end),
    timezone: item.allDay ? zone : item.timezone,
    firstDay,
    lastDay,
    days: spanOf(firstDay, lastDay),
    categoryId: item.categoryId ?? "",
    location: item.location ?? "",
    description: item.description ?? "",
  };
}

// The fields that say when go together, as one.
const PARTS = [
  "title",
  "type",
  "time",
  "categoryId",
  "location",
  "description",
] as const;
export type Part = (typeof PARTS)[number];

export const PART_NAMES: Record<Part, string> = {
  title: "Title",
  type: "Kind",
  time: "When",
  categoryId: "Category",
  location: "Location",
  description: "Description",
};

// What the server would save for it, so that a space at the end is not taken
// for a difference.
function saved(values: Values, part: Part): string {
  if (part === "time") return JSON.stringify(whenOf(values));
  if (part === "type" || part === "categoryId") return values[part];
  return values[part].normalize("NFC").replace(/\r\n?/g, "\n").trim();
}

function asTyped(values: Values, part: Part): string {
  return part === "time" ? saved(values, part) : values[part];
}

// The parts to send: those that have been edited, together with any "also"
// given. A change of kind sends the times only if the kind needs other ones.
export const editedParts = (from: Values, to: Values, also: Part[] = []) =>
  PARTS.filter(
    (part) => also.includes(part) || asTyped(from, part) !== asTyped(to, part),
  );

// The parts that would be saved differently.
export const differingParts = (one: Values, other: Values) =>
  PARTS.filter((part) => saved(one, part) !== saved(other, part));

// Whether that kind has room for these times.
function canHold(kind: Kind, times: Values): boolean {
  if (kind === times.type) return true;
  if (isAllDay(times)) {
    return (
      canBeAllDay(kind) &&
      (kind !== "REMINDER" || times.firstDay === times.lastDay)
    );
  }
  // A reminder has no end.
  return kind !== "REMINDER" || times.type === "REMINDER";
}

// What the person has changed, to be kept over a version saved elsewhere. A
// change of kind alone is not a change of the times, though it may need other
// fields. Times that the saved kind cannot hold bring their kind with them.
export function keptParts(
  from: Values,
  to: Values,
  saved: Values,
  also: Part[] = [],
): Part[] {
  const parts = editedParts(switched(from, { type: to.type }), to, also);
  if (from.type !== to.type) parts.push("type");
  if (parts.includes("time") && !canHold(saved.type, to)) parts.push("type");
  // Saved days that the new kind cannot hold are not turned into times unseen.
  if (parts.includes("type") && isAllDay(saved) && !canHold(to.type, saved)) {
    parts.push("time");
  }
  return PARTS.filter((part) => parts.includes(part));
}

// "onto" with the given parts taken from "values".
export function withParts(onto: Values, values: Values, parts: Part[]): Values {
  let result = { ...onto };
  if (parts.includes("type")) result = switched(result, { type: values.type });
  for (const part of parts) {
    if (part === "time") {
      const { allDay, start, end, length, timezone } = values;
      const { firstDay, lastDay, days } = values;
      Object.assign(result, { allDay, start, end, length, timezone });
      Object.assign(result, { firstDay, lastDay, days });
    } else if (part !== "type") {
      result[part] = values[part];
    }
  }
  return result;
}

export function changeOf(values: Values, parts: Part[]): ItemChange {
  const change: ItemChange = {};
  for (const part of parts) {
    if (part === "time") {
      Object.assign(change, whenOf(values));
    } else if (part === "type") {
      change.type = values.type;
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

function timeWords(values: Values): string {
  const { start, end, timezone, firstDay, lastDay, type } = values;
  if (isAllDay(values)) {
    const one = type === "REMINDER" || firstDay === lastDay;
    return `All day, ${onDay(firstDay)}${one ? "" : ` to ${onDay(lastDay)}`}`;
  }
  if (type === "REMINDER") {
    return `${onDay(start.date)}, ${start.time} (${timezone})`;
  }
  const to =
    start.date === end.date ? end.time : `${onDay(end.date)} ${end.time}`;
  return `${onDay(start.date)}, ${start.time} to ${to} (${timezone})`;
}

export function partWords(
  values: Values,
  part: Part,
  categories: Category[],
): string {
  if (part === "time") return timeWords(values);
  if (part === "type") return KIND_NAMES[values.type];
  if (part === "categoryId") {
    if (!values.categoryId) return "None";
    const found = categories.find(({ id }) => id === values.categoryId);
    return found?.name ?? "A category that no longer exists";
  }
  return values[part] || "None";
}
