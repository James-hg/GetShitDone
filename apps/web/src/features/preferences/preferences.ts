import { api } from "@/api/client";
import { asProblem, RequestFailed, requestIdOf } from "@/api/problem";

export const PREFERENCES_KEY = ["preferences"];

export type SaveOutcome =
  | { kind: "saved" }
  | { kind: "invalidFields"; messages: string[] }
  | { kind: "failed"; requestId?: string };

export async function getPreferences() {
  const { data, error, response } = await api.GET("/preferences");
  if (response.ok && data) return data;
  throw new RequestFailed(requestIdOf(error, response));
}

export async function changeZone(timezone: string): Promise<SaveOutcome> {
  try {
    const { error, response } = await api.PATCH("/preferences", {
      body: { timezone },
    });
    if (response.ok) return { kind: "saved" };

    const problem = asProblem(error);
    const messages =
      problem.code === "INVALID_FIELDS"
        ? (problem.fieldErrors ?? [])
            .filter(({ field }) => field === "timezone")
            .map(({ message }) => message)
        : [];
    if (messages.length > 0) return { kind: "invalidFields", messages };
    return { kind: "failed", requestId: requestIdOf(error, response) };
  } catch {
    return { kind: "failed" };
  }
}

// The saved zone is always offered. Browsers name some zones differently, such
// as Asia/Calcutta and Asia/Kolkata, and a list without the saved one would show
// another zone as selected.
export function zoneChoices(saved: string): string[] {
  const zones = Intl.supportedValuesOf("timeZone");
  return zones.includes(saved) ? zones : [...zones, saved].sort();
}
