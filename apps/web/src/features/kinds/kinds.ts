// The four kinds of item, and the words for them.
import type { components } from "@/api/schema";

export type Kind = components["schemas"]["Item"]["type"];

export const KINDS: Kind[] = ["EVENT", "WORK_BLOCK", "FREE_BLOCK", "REMINDER"];

export const KIND_NAMES: Record<Kind, string> = {
  EVENT: "Event",
  WORK_BLOCK: "Work Block",
  FREE_BLOCK: "Free Block",
  REMINDER: "Reminder",
};

// As it reads in the middle of a sentence.
export const KIND_NOUNS: Record<Kind, string> = {
  EVENT: "event",
  WORK_BLOCK: "Work Block",
  FREE_BLOCK: "Free Block",
  REMINDER: "reminder",
};

export const KIND_MEANINGS: Record<Kind, string> = {
  EVENT: "Something that happens at a set time, or all day.",
  WORK_BLOCK: "Time you set aside to work.",
  FREE_BLOCK: "Time you keep free.",
  REMINDER: "Shows in your calendar. It does not notify you.",
};

export const canBeAllDay = (kind: Kind) =>
  kind === "EVENT" || kind === "REMINDER";
