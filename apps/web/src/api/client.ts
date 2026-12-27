import createClient, { type Middleware } from "openapi-fetch";
import type { paths } from "./schema";

const CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
// The first is used wherever the site is served over HTTPS, the second locally.
const CSRF_COOKIES = ["__Host-csrf", "csrf"];

function csrfToken(): string | undefined {
  const cookies = new Map(
    document.cookie.split("; ").map((pair) => {
      const equals = pair.indexOf("=");
      return [pair.slice(0, equals), pair.slice(equals + 1)];
    }),
  );
  return CSRF_COOKIES.map((name) => cookies.get(name)).find(Boolean);
}

// The API refuses a change unless a header repeats the value of its CSRF cookie.
// Another site can send our cookies but cannot read them.
const csrf: Middleware = {
  async onRequest({ request }) {
    if (!CHANGING_METHODS.has(request.method)) return;

    // Any GET sets the cookie, even one that answers 401.
    if (!csrfToken()) await api.GET("/me");

    const token = csrfToken();
    if (token) request.headers.set("X-XSRF-TOKEN", token);
    return request;
  },
};

// Pages are also rendered on the server, which has no address and sends nothing.
const origin = typeof window === "undefined" ? "" : window.location.origin;

export const api = createClient<paths>({
  // The web app's own address, which forwards to the API (ADR 0004).
  baseUrl: `${origin}/api/v1`,
  // Looked up on each call, so that tests can replace it.
  fetch: (request) => fetch(request),
});

api.use(csrf);
