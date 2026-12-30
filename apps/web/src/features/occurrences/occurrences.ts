// What appears between two dates. Today and Calendar both read through here, so
// they cannot disagree.
import { api } from "@/api/client";
import { RequestFailed, requestIdOf } from "@/api/problem";
import type { components } from "@/api/schema";

export type Occurrence = components["schemas"]["Occurrence"];

// Every query for what appears in a date range starts with this key, so that a
// change can mark them all as out of date.
export const OCCURRENCES_KEY = ["occurrences"];

// "to" is not included. The dates and times of the answer are in "zone".
export async function listOccurrences(from: string, to: string, zone: string) {
  const { data, error, response } = await api.GET("/occurrences", {
    params: { query: { from, to, zone } },
  });
  if (response.ok && data) return data;
  throw new RequestFailed(requestIdOf(error, response));
}
