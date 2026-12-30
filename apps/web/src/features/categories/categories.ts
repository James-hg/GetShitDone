import { api } from "@/api/client";
import { asProblem, RequestFailed, requestIdOf } from "@/api/problem";
import type { components } from "@/api/schema";

export type Category = components["schemas"]["Category"];
export type CategoryValues = components["schemas"]["NewCategory"];
export type FieldName = "name" | "color" | "countsTowardWorkload";
export type FieldErrors = Partial<Record<FieldName, string[]>>;

export const CATEGORIES_KEY = ["categories"];

export type SaveFailure =
  | { kind: "invalidFields"; fieldErrors: FieldErrors }
  | { kind: "notFound" }
  | { kind: "failed"; requestId?: string };
export type SaveOutcome = { kind: "saved" } | SaveFailure;
export type DeleteOutcome =
  // No undo when it had already gone.
  | { kind: "deleted"; undo?: components["schemas"]["Undo"] }
  | { kind: "failed"; requestId?: string };

export async function listCategories() {
  const { data, error, response } = await api.GET("/categories");
  if (response.ok && data) return data;
  throw new RequestFailed(requestIdOf(error, response));
}

function isFieldName(field: string): field is FieldName {
  return ["name", "color", "countsTowardWorkload"].includes(field);
}

function saveFailure(error: unknown, response: Response): SaveFailure {
  const problem = asProblem(error);
  if (problem.code === "NOT_FOUND") return { kind: "notFound" };
  if (problem.code === "INVALID_FIELDS") {
    const fieldErrors: FieldErrors = {};
    for (const { field, message } of problem.fieldErrors ?? []) {
      if (isFieldName(field)) (fieldErrors[field] ??= []).push(message);
    }
    if (Object.keys(fieldErrors).length > 0) {
      return { kind: "invalidFields", fieldErrors };
    }
  }
  return { kind: "failed", requestId: requestIdOf(error, response) };
}

export async function createCategory(
  body: CategoryValues,
): Promise<SaveOutcome> {
  try {
    const { error, response } = await api.POST("/categories", { body });
    return response.ok ? { kind: "saved" } : saveFailure(error, response);
  } catch {
    return { kind: "failed" };
  }
}

export async function changeCategory(
  id: string,
  body: CategoryValues,
): Promise<SaveOutcome> {
  try {
    const { error, response } = await api.PATCH("/categories/{id}", {
      params: { path: { id } },
      body,
    });
    return response.ok ? { kind: "saved" } : saveFailure(error, response);
  } catch {
    return { kind: "failed" };
  }
}

export async function deleteCategory(id: string): Promise<DeleteOutcome> {
  try {
    const { data, error, response } = await api.DELETE("/categories/{id}", {
      params: { path: { id } },
    });
    if (response.ok) return { kind: "deleted", undo: data?.undo };
    // Not found means it is already gone, which is what was asked for.
    if (asProblem(error).code === "NOT_FOUND") return { kind: "deleted" };
    return { kind: "failed", requestId: requestIdOf(error, response) };
  } catch {
    return { kind: "failed" };
  }
}
