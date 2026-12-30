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

// Safari can show a page a new cookie a moment after the answer that set it.
const COOKIE_WAIT_MS = 1_000;

async function newCsrfToken(): Promise<string | undefined> {
  // Any GET sets the cookie, even one that answers 401.
  await api.GET("/me");
  const end = Date.now() + COOKIE_WAIT_MS;
  while (!csrfToken() && Date.now() < end) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return csrfToken();
}

// The API refuses a change unless a header repeats the value of its CSRF cookie.
// Another site can send our cookies but cannot read them.
const csrf: Middleware = {
  async onRequest({ request }) {
    if (!CHANGING_METHODS.has(request.method)) return;

    const token = csrfToken() ?? (await newCsrfToken());
    if (token) request.headers.set("X-XSRF-TOKEN", token);
    return request;
  },
};

const signedOutListeners = new Set<() => void>();

// Calls the listener whenever a request finds there is no session. Only the
// signed-in pages listen, so login and register never redirect because of it.
export function onSignedOut(listener: () => void): () => void {
  signedOutListeners.add(listener);
  return () => void signedOutListeners.delete(listener);
}

// Decided by the code: a wrong password at login is also a 401.
const signedOut: Middleware = {
  async onResponse({ response }) {
    if (response.status !== 401) return;
    const problem = await response
      .clone()
      .json()
      .catch(() => null);
    if (problem?.code === "UNAUTHENTICATED") {
      signedOutListeners.forEach((listener) => listener());
    }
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

api.use(csrf, signedOut);
