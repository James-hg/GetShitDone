import { api } from "@/api/client";
import { asProblem, RequestFailed, requestIdOf } from "@/api/problem";
import type { components } from "@/api/schema";

export type NewItem = components["schemas"]["NewItem"];
type AnyItem = components["schemas"]["Item"];
type TimeField = "timezone" | "startLocal" | "endLocal" | "startAt" | "endAt";
export type Item = AnyItem & { [name in TimeField]: string };
export type ItemChange = components["schemas"]["ItemChange"];
export type Undo = components["schemas"]["Undo"];
export type FieldName =
  | "title"
  | "startLocal"
  | "endLocal"
  | "timezone"
  | "categoryId"
  | "location"
  | "description";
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
  "location",
  "description",
] satisfies FieldName[];

const isFieldName = (field: string): field is FieldName =>
  FIELD_NAMES.includes(field);

// The messages of a refusal that names fields of the form, if it does.
function fieldErrorsOf(problem: ReturnType<typeof asProblem>) {
  if (problem.code !== "INVALID_FIELDS") return;
  const fieldErrors: FieldErrors = {};
  for (const one of problem.fieldErrors ?? []) {
    if (!isFieldName(one.field)) continue;
    const found = (fieldErrors[one.field] ??= { messages: [] });
    found.messages.push(one.message);
    found.suggestion ??= one.suggestion;
  }
  return Object.keys(fieldErrors).length > 0 ? fieldErrors : undefined;
}

type Unsaved = { kind: "noAnswer" | "failed"; requestId?: string };

// A server error that is not the API's own comes from something in between,
// which may have lost the answer after the API saved.
function unsaved(error: unknown, response: Response): Unsaved {
  const lost = response.status >= 500 && !asProblem(error).code;
  return {
    kind: lost ? "noAnswer" : "failed",
    requestId: requestIdOf(error, response),
  };
}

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
    const fieldErrors = fieldErrorsOf(problem);
    if (fieldErrors) return { kind: "invalidFields", fieldErrors };
    return unsaved(error, response);
  } catch {
    return { kind: "noAnswer" };
  }
}

export const ITEM_KEY = ["item"];

// Stopgap until CAL-09W: what is all-day or has no end cannot be opened yet.
const hasTimes = (item: AnyItem): item is Item =>
  item.startAt !== null && item.endAt !== null;

// Null when there is no such event, or it is another account's.
export async function getItem(id: string): Promise<Item | null> {
  const { data, error, response } = await api.GET("/items/{id}", {
    params: { path: { id } },
  });
  if (response.ok && data && hasTimes(data)) return data;
  if (asProblem(error).code === "NOT_FOUND") return null;
  throw new RequestFailed(requestIdOf(error, response));
}

// From the version in the body, not the ETag header, which a host may rewrite.
const from = (id: string, version: number) => ({
  path: { id },
  header: { "If-Match": `"${version}"` },
});

export type ChangeOutcome =
  | { kind: "saved"; item: Item; undo: Undo | null }
  | { kind: "invalidFields"; fieldErrors: FieldErrors }
  | { kind: "changedSince" }
  | { kind: "notFound" }
  | Unsaved;

export async function changeItem(
  id: string,
  version: number,
  body: ItemChange,
): Promise<ChangeOutcome> {
  try {
    const { data, error, response } = await api.PATCH("/items/{id}", {
      params: from(id, version),
      body,
    });
    if (response.ok && data && hasTimes(data.item)) {
      return { kind: "saved", item: data.item, undo: data.undo };
    }

    const problem = asProblem(error);
    if (problem.code === "CHANGED_SINCE") return { kind: "changedSince" };
    if (problem.code === "NOT_FOUND") return { kind: "notFound" };
    const fieldErrors = fieldErrorsOf(problem);
    if (fieldErrors) return { kind: "invalidFields", fieldErrors };
    return unsaved(error, response);
  } catch {
    return { kind: "noAnswer" };
  }
}

export type DeleteOutcome =
  // No undo when it had already gone.
  { kind: "deleted"; undo?: Undo } | { kind: "changedSince" } | Unsaved;

export async function deleteItem(
  id: string,
  version: number,
): Promise<DeleteOutcome> {
  try {
    const { data, error, response } = await api.DELETE("/items/{id}", {
      params: from(id, version),
    });
    if (response.ok && data) return { kind: "deleted", undo: data.undo };

    const { code } = asProblem(error);
    if (code === "NOT_FOUND") return { kind: "deleted" };
    if (code === "CHANGED_SINCE") return { kind: "changedSince" };
    return unsaved(error, response);
  } catch {
    return { kind: "noAnswer" };
  }
}
