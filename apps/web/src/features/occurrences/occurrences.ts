// What appears between two dates. Today and Calendar both read through here, so
// they cannot disagree.
import { api } from "@/api/client";
import { RequestFailed, requestIdOf } from "@/api/problem";
import type { components } from "@/api/schema";

type Any = components["schemas"]["Occurrence"];
type TimeField = "timezone" | "startLocal" | "endLocal" | "startAt" | "endAt";
export type Occurrence = Any & { [name in TimeField]: string };

// Stopgap until CAL-09W: what is all-day or has no end is not shown yet.
const hasTimes = (one: Any): one is Occurrence =>
  one.startAt !== null && one.endAt !== null;

// Every query for what appears in a date range starts with this key, so that a
// change can mark them all as out of date.
export const OCCURRENCES_KEY = ["occurrences"];

// "to" is not included. The dates and times of the answer are in "zone".
export async function listOccurrences(from: string, to: string, zone: string) {
  const { data, error, response } = await api.GET("/occurrences", {
    params: { query: { from, to, zone } },
  });
  if (response.ok && data) return data.filter(hasTimes);
  throw new RequestFailed(requestIdOf(error, response));
}
