// What appears between two dates. Today and Calendar both read through here, so
// they cannot disagree.
import { api } from "@/api/client";
import { asProblem, RequestFailed, requestIdOf } from "@/api/problem";
import type { components } from "@/api/schema";

// Which fields an occurrence has depends on whether it is all-day, as the
// contract says. A reminder at a time has no end.
export type Occurrence = components["schemas"]["Occurrence"] &
  (
    | { allDay: true; startDate: string; endDate: string }
    | {
        allDay: false;
        timezone: string;
        startLocal: string;
        startAt: string;
        endLocal: string | null;
        endAt: string | null;
      }
  );

// Every query for what appears in a date range starts with this key, so that a
// change can mark them all as out of date.
export const OCCURRENCES_KEY = ["occurrences"];

// "to" is not included. The dates and times of the answer are in "zone".
export async function listOccurrences(from: string, to: string, zone: string) {
  const { data, error, response } = await api.GET("/occurrences", {
    params: { query: { from, to, zone } },
  });
  if (response.ok && data) return data as Occurrence[];
  throw new RequestFailed(requestIdOf(error, response), asProblem(error).code);
}
