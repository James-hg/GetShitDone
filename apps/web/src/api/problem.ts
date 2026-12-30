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

// Thrown where a failure has to travel as an exception, as in a query.
export class RequestFailed extends Error {
  constructor(
    readonly requestId?: string,
    // The API's own word for what went wrong, if it gave one.
    readonly code?: string,
  ) {
    super("The request failed");
  }
}
