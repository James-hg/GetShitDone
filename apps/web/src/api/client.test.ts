import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, onSignedOut } from "./client";

let sent: Request[] = [];

beforeEach(() => {
  sent = [];
  vi.stubGlobal("fetch", async (request: Request) => {
    sent.push(request);
    // Like the API: a GET sets the cookie, even while refusing the request.
    if (request.method === "GET") {
      document.cookie = "csrf=from-get-me";
      return new Response("{}", { status: 401 });
    }
    return new Response(null, { status: 204 });
  });
});

afterEach(() => {
  document.cookie = "csrf=; max-age=0";
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const calls = () =>
  sent.map((request) => `${request.method} ${new URL(request.url).pathname}`);
const header = () => sent.at(-1)?.headers.get("X-XSRF-TOKEN");

test("copies the local CSRF cookie into the header", async () => {
  document.cookie = "csrf=abc==";

  await api.POST("/auth/logout");

  expect(calls()).toEqual(["POST /api/v1/auth/logout"]);
  expect(header()).toBe("abc==");
});

test.each([
  ["__Host-csrf=secure", "secure"],
  ["csrf=plain; __Host-csrf=secure", "secure"],
  ["other=1; csrf=plain", "plain"],
])("reads the token from the cookies %j", async (cookies, token) => {
  // jsdom refuses to store a __Host- cookie over http, so fake the getter.
  vi.spyOn(document, "cookie", "get").mockReturnValue(cookies);

  await api.POST("/auth/logout");

  expect(header()).toBe(token);
});

test("calls GET /me first when there is no cookie", async () => {
  await api.POST("/auth/logout");

  expect(calls()).toEqual(["GET /api/v1/me", "POST /api/v1/auth/logout"]);
  expect(header()).toBe("from-get-me");
});

// As seen in WebKit: the login was sent without the header, and refused.
test("waits for a cookie that appears after its answer", async () => {
  vi.stubGlobal("fetch", async (request: Request) => {
    sent.push(request);
    if (request.method === "GET") {
      setTimeout(() => (document.cookie = "csrf=late"), 50);
    }
    return new Response("{}", { status: 401 });
  });

  await api.POST("/auth/login", { body: { email: "", password: "" } });

  expect(calls()).toEqual(["GET /api/v1/me", "POST /api/v1/auth/login"]);
  expect(header()).toBe("late");
});

test("sends the request without a token if no cookie appears", async () => {
  vi.stubGlobal("fetch", async (request: Request) => {
    sent.push(request);
    return new Response("{}", { status: 401 });
  });

  await api.POST("/auth/logout");

  expect(calls()).toEqual(["GET /api/v1/me", "POST /api/v1/auth/logout"]);
  expect(header()).toBeNull();
});

test.each(["put", "patch", "delete"])("protects %s too", async (method) => {
  document.cookie = "csrf=abc";
  // The contract has no such operation yet, so the types do not offer one.
  const request = api.request as (m: string, path: string) => Promise<unknown>;

  await request(method, "/me");

  expect(header()).toBe("abc");
});

test("leaves a GET alone", async () => {
  await api.GET("/me");

  expect(calls()).toEqual(["GET /api/v1/me"]);
  expect(header()).toBeNull();
});

function answerWith(status: number, body: object) {
  document.cookie = "csrf=abc";
  vi.stubGlobal(
    "fetch",
    async () => new Response(JSON.stringify(body), { status }),
  );
}

test("tells listeners when any request finds no session", async () => {
  answerWith(401, { code: "UNAUTHENTICATED" });
  const listener = vi.fn();
  const stop = onSignedOut(listener);

  const { error } = await api.POST("/auth/logout");
  await api.GET("/me");

  expect(listener).toHaveBeenCalledTimes(2);
  // The caller can still read the answer.
  expect(error).toEqual({ code: "UNAUTHENTICATED" });
  stop();
  await api.GET("/me");
  expect(listener).toHaveBeenCalledTimes(2);
});

test.each([
  [401, { code: "BAD_CREDENTIALS" }],
  [401, {}],
  [403, { code: "CSRF_INVALID" }],
  [500, { code: "INTERNAL" }],
])("says nothing for %i %j", async (status, body) => {
  answerWith(status, body);
  const listener = vi.fn();
  const stop = onSignedOut(listener);

  await api.GET("/me");

  expect(listener).not.toHaveBeenCalled();
  stop();
});
