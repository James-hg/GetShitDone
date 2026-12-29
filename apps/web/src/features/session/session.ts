import { api } from "@/api/client";
import { asProblem, requestIdOf } from "@/api/problem";
import type { components } from "@/api/schema";

export type Account = components["schemas"]["AccountSummary"];
export type LoginRequest = components["schemas"]["LoginRequest"];

export type AccountOutcome =
  | { kind: "signedIn"; account: Account }
  | { kind: "signedOut" }
  | { kind: "failed"; requestId?: string };

export type LoginOutcome =
  | { kind: "loggedIn" }
  | { kind: "badCredentials" }
  | { kind: "tooManyAttempts"; retryAfterSeconds?: number }
  | { kind: "failed"; requestId?: string };

export async function getAccount(): Promise<AccountOutcome> {
  try {
    const { data, error, response } = await api.GET("/me");
    if (response.ok && data) return { kind: "signedIn", account: data };
    if (asProblem(error).code === "UNAUTHENTICATED") {
      return { kind: "signedOut" };
    }
    return { kind: "failed", requestId: requestIdOf(error, response) };
  } catch {
    // No connection is not the same as no session.
    return { kind: "failed" };
  }
}

export async function logIn(body: LoginRequest): Promise<LoginOutcome> {
  try {
    const { error, response } = await api.POST("/auth/login", { body });
    if (response.ok) return { kind: "loggedIn" };

    const { code } = asProblem(error);
    if (code === "BAD_CREDENTIALS") return { kind: "badCredentials" };
    if (code === "TOO_MANY_ATTEMPTS") {
      const seconds = Number(response.headers.get("Retry-After"));
      return {
        kind: "tooManyAttempts",
        retryAfterSeconds: seconds > 0 ? seconds : undefined,
      };
    }
    return { kind: "failed", requestId: requestIdOf(error, response) };
  } catch {
    return { kind: "failed" };
  }
}

// True once there is no session, including when it had already ended.
export async function logOut(): Promise<boolean> {
  try {
    const { error, response } = await api.POST("/auth/logout");
    return response.ok || asProblem(error).code === "UNAUTHENTICATED";
  } catch {
    return false;
  }
}
