import type { components } from "./schema";

type Problem = components["schemas"]["Problem"];

// A failure from something in between, such as a proxy, is not a Problem.
export function asProblem(error: unknown): Partial<Problem> {
  return typeof error === "object" && error !== null ? error : {};
}

// The reference to quote when reporting a failure, if there is one.
export function requestIdOf(
  error: unknown,
  response: Response,
): string | undefined {
  return (
    asProblem(error).requestId ??
    response.headers.get("X-Request-Id") ??
    undefined
  );
}
