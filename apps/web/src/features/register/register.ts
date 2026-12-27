import { api } from "@/api/client";
import type { components } from "@/api/schema";

export type RegisterRequest = components["schemas"]["RegisterRequest"];
export type FieldName = "email" | "displayName" | "password";
export type FieldErrors = Partial<Record<FieldName, string[]>>;

export type Outcome =
  | { kind: "created" }
  | { kind: "invalidFields"; fieldErrors: FieldErrors }
  | { kind: "invitationInvalid" }
  | { kind: "failed"; requestId?: string };

type Problem = components["schemas"]["Problem"];

function isFieldName(field: string): field is FieldName {
  return field === "email" || field === "displayName" || field === "password";
}

export async function register(body: RegisterRequest): Promise<Outcome> {
  try {
    const { error, response } = await api.POST("/auth/register", { body });
    if (response.ok) return { kind: "created" };

    // A failure from something in between, such as a proxy, is not a Problem.
    const problem: Partial<Problem> =
      typeof error === "object" && error !== null ? error : {};

    if (problem.code === "INVITATION_INVALID") {
      return { kind: "invitationInvalid" };
    }
    if (problem.code === "INVALID_FIELDS") {
      const fieldErrors: FieldErrors = {};
      for (const { field, message } of problem.fieldErrors ?? []) {
        if (isFieldName(field)) (fieldErrors[field] ??= []).push(message);
      }
      // With nothing to show beside a field, it is a general failure.
      if (Object.keys(fieldErrors).length > 0) {
        return { kind: "invalidFields", fieldErrors };
      }
    }
    return {
      kind: "failed",
      requestId:
        problem.requestId ?? response.headers.get("X-Request-Id") ?? undefined,
    };
  } catch {
    return { kind: "failed" };
  }
}
