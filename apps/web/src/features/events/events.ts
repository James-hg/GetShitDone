import { api } from "@/api/client";
import { asProblem, requestIdOf } from "@/api/problem";
import type { components } from "@/api/schema";

export type NewItem = components["schemas"]["NewItem"];
export type FieldName =
  "title" | "startLocal" | "endLocal" | "timezone" | "categoryId";
export type FieldError = {
  messages: string[];
  suggestion?: string;
  // Which of a date and a time is wrong, when it is not both.
  parts?: ("date" | "time")[];
};
export type FieldErrors = Partial<Record<FieldName, FieldError>>;

export type SaveOutcome =
  | { kind: "saved"; title: string }
  | { kind: "invalidFields"; fieldErrors: FieldErrors }
  | { kind: "alreadySaved" }
  // The API may or may not have saved the event.
  | { kind: "noAnswer"; requestId?: string }
  | { kind: "failed"; requestId?: string };

const FIELD_NAMES: string[] = [
  "title",
  "startLocal",
  "endLocal",
  "timezone",
  "categoryId",
] satisfies FieldName[];

const isFieldName = (field: string): field is FieldName =>
  FIELD_NAMES.includes(field);

// Sending the same key and details again saves nothing new.
export async function createEvent(
  key: string,
  body: NewItem,
): Promise<SaveOutcome> {
  try {
    const { data, error, response } = await api.POST("/items", {
      params: { header: { "Idempotency-Key": key } },
      body,
    });
    if (response.ok && data) return { kind: "saved", title: data.title };

    const problem = asProblem(error);
    if (problem.code === "ALREADY_SAVED") return { kind: "alreadySaved" };
    if (problem.code === "INVALID_FIELDS") {
      const fieldErrors: FieldErrors = {};
      for (const one of problem.fieldErrors ?? []) {
        if (!isFieldName(one.field)) continue;
        const found = (fieldErrors[one.field] ??= { messages: [] });
        found.messages.push(one.message);
        found.suggestion ??= one.suggestion;
      }
      if (Object.keys(fieldErrors).length > 0) {
        return { kind: "invalidFields", fieldErrors };
      }
    }
    // A server error that is not the API's own comes from something in between,
    // which may have lost the answer after the API saved.
    const lost = response.status >= 500 && !problem.code;
    return {
      kind: lost ? "noAnswer" : "failed",
      requestId: requestIdOf(error, response),
    };
  } catch {
    return { kind: "noAnswer" };
  }
}
