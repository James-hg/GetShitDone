import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode, useEffect } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { SignedInShell } from "./SignedInShell";

const replacePage = vi.hoisted(() => vi.fn());
vi.mock("./replacePage", () => ({ replacePage }));

let pathname = "/";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

type Answer = () => Response | Promise<Response>;
let me: Answer;
let logout: Answer;
let calls: string[] = [];

const account = () =>
  new Response(JSON.stringify({ displayName: "Sam" }), { status: 200 });
const loggedOut = () => new Response(null, { status: 204 });
const noSession = () =>
  new Response(JSON.stringify({ code: "UNAUTHENTICATED" }), { status: 401 });
const offline = () => Promise.reject(new TypeError("Failed to fetch"));
const broken = () =>
  new Response("Internal Server Error", {
    status: 500,
    headers: { "X-Request-Id": "req-9" },
  });

beforeEach(() => {
  replacePage.mockReset();
  pathname = "/";
  window.history.replaceState(null, "", "/");
  me = account;
  logout = loggedOut;
  calls = [];
  document.cookie = "csrf=abc";
  vi.stubGlobal("fetch", async (request: Request) => {
    const path = new URL(request.url).pathname;
    calls.push(`${request.method} ${path}`);
    return path.endsWith("/auth/logout") ? logout() : me();
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.cookie = "csrf=; max-age=0";
});

const page = () => (
  <StrictMode>
    <SignedInShell>
      <h1>Private page</h1>
    </SignedInShell>
  </StrictMode>
);
const settle = () => act(async () => {});

// Keeps GET /me waiting until the test says what it answers. Every request gets
// a response of its own, as a body can be read only once.
function slowAnswer() {
  const held = Promise.withResolvers<Answer>();
  me = () => held.promise.then((answer) => answer());
  return held;
}

async function open() {
  const view = render(page());
  await settle();
  return view;
}

const content = () => screen.queryByRole("heading", { name: "Private page" });
const name = () => screen.queryByText("Sam");
const logOutButton = () => screen.getByRole("button", { name: /Log/ });
const loading = () => screen.getByRole("status").textContent;

function expectNothingPrivate() {
  expect(content()).toBeNull();
  expect(name()).toBeNull();
}

test("shows nothing private until the session is confirmed", async () => {
  const held = slowAnswer();
  await open();

  expect(loading()).toBe("Loading…");
  expectNothingPrivate();

  await act(async () => held.resolve(account));

  await vi.waitFor(() => expect(content()).not.toBeNull());
  expect(name()).not.toBeNull();
});

test("marks the current page in the navigation", async () => {
  pathname = "/calendar";
  await open();

  const current = (label: string) =>
    screen.getByRole("link", { name: label }).getAttribute("aria-current");
  expect(current("Calendar")).toBe("page");
  expect(current("Today")).toBeNull();
});

test("goes to login, remembering the page, without a session", async () => {
  window.history.replaceState(null, "", "/calendar?week=2");
  me = noSession;
  await open();

  await vi.waitFor(() =>
    expect(replacePage).toHaveBeenCalledWith(
      "/login?next=%2Fcalendar%3Fweek%3D2",
    ),
  );
  expectNothingPrivate();
});

test.each([
  ["no connection", offline, ""],
  ["a server error", broken, " Reference: req-9"],
])("offers a retry, not login, for %s", async (_name, answer, reference) => {
  me = answer;
  await open();

  expect((await screen.findByRole("alert")).textContent).toBe(
    `Could not reach the server. Check your connection and try again.${reference}`,
  );
  expect(content()).toBeNull();
  expect(replacePage).not.toHaveBeenCalled();

  me = account;
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));

  await vi.waitFor(() => expect(content()).not.toBeNull());
});

test("checks the session again for each page", async () => {
  const view = await open();
  await vi.waitFor(() => expect(content()).not.toBeNull());
  const held = slowAnswer();

  pathname = "/calendar";
  view.rerender(page());

  // Hidden again until the new answer arrives.
  expect(content()).toBeNull();
  await act(async () => held.resolve(noSession));
  await vi.waitFor(() => expect(replacePage).toHaveBeenCalled());
});

describe("logging out", () => {
  async function openAndLogOut() {
    await open();
    await vi.waitFor(() => expect(name()).not.toBeNull());
    await userEvent.click(logOutButton());
    await settle();
  }

  test.each([
    ["succeeds", loggedOut],
    ["finds the session already over", noSession],
  ])("removes everything and goes to /login when it %s", async (_n, answer) => {
    logout = answer;
    await openAndLogOut();

    await vi.waitFor(() =>
      expect(replacePage).toHaveBeenCalledExactlyOnceWith("/login"),
    );
    expectNothingPrivate();
  });

  test.each([
    ["cannot be sent", offline],
    ["fails on the server", broken],
    [
      "is refused for its CSRF token",
      () =>
        new Response(JSON.stringify({ code: "CSRF_INVALID" }), { status: 403 }),
    ],
  ])("keeps the person logged in when it %s", async (_name, answer) => {
    logout = answer;
    await openAndLogOut();

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Could not log out. You are still logged in. Try again.",
    );
    expect(content()).not.toBeNull();
    expect(replacePage).not.toHaveBeenCalled();

    logout = loggedOut;
    await userEvent.click(logOutButton());

    await vi.waitFor(() => expect(replacePage).toHaveBeenCalledWith("/login"));
  });

  test("sends one request for two presses", async () => {
    const held = Promise.withResolvers<Response>();
    logout = () => held.promise;
    await openAndLogOut();
    await userEvent.click(logOutButton());

    expect(calls.filter((call) => call.startsWith("POST"))).toHaveLength(1);
    await act(async () => held.resolve(loggedOut()));
  });
});

describe("a page the browser brings back", () => {
  async function raise(type: string, persisted: boolean) {
    await act(async () => {
      window.dispatchEvent(new PageTransitionEvent(type, { persisted }));
    });
  }

  async function openShown() {
    await open();
    await vi.waitFor(() => expect(content()).not.toBeNull());
  }

  test("is emptied as it is put away", async () => {
    await openShown();
    await raise("pagehide", true);

    expectNothingPrivate();
  });

  test("hides what it showed and checks the session again", async () => {
    await openShown();
    const held = slowAnswer();

    await raise("pageshow", true);

    expectNothingPrivate();
    await act(async () => held.resolve(noSession));
    await vi.waitFor(() => expect(replacePage).toHaveBeenCalled());
  });

  test("can leave again after it has already left once", async () => {
    await openShown();
    await userEvent.click(logOutButton());
    await vi.waitFor(() => expect(replacePage).toHaveBeenCalledWith("/login"));
    replacePage.mockReset();
    me = noSession;

    await raise("pageshow", true);

    await vi.waitFor(() =>
      expect(replacePage).toHaveBeenCalledWith("/login?next=%2F"),
    );
    expectNothingPrivate();
  });

  test("is left alone on an ordinary load", async () => {
    await openShown();
    const before = calls.length;

    await raise("pageshow", false);

    expect(content()).not.toBeNull();
    expect(calls).toHaveLength(before);
  });
});

describe("what was read from the server", () => {
  let cache: QueryClient;

  // Stands for a page that has read something private.
  function Reader() {
    const client = useQueryClient();
    useEffect(() => {
      cache = client;
    }, [client]);
    return <h1>Private page</h1>;
  }

  const reader = () => (
    <SignedInShell>
      <Reader />
    </SignedInShell>
  );
  const held = () => cache.getQueryData(["categories"]);

  async function openWithData() {
    const view = render(reader());
    await vi.waitFor(() => expect(content()).not.toBeNull());
    cache.setQueryData(["categories"], ["School"]);
    return view;
  }

  async function raise(type: string) {
    await act(async () => {
      window.dispatchEvent(new PageTransitionEvent(type, { persisted: true }));
    });
  }

  test.each(["pagehide", "pageshow"])("is emptied on %s", async (type) => {
    await openWithData();

    await raise(type);

    expect(held()).toBeUndefined();
  });

  test("is emptied on logout", async () => {
    await openWithData();

    await userEvent.click(logOutButton());

    await vi.waitFor(() => expect(replacePage).toHaveBeenCalled());
    expect(held()).toBeUndefined();
  });

  test("is emptied when the session turns out to have ended", async () => {
    const view = await openWithData();
    me = noSession;

    pathname = "/calendar";
    view.rerender(reader());

    await vi.waitFor(() => expect(replacePage).toHaveBeenCalled());
    expect(held()).toBeUndefined();
  });

  test.each([
    ["kept for the same account", "1", ["School"]],
    ["emptied when another account is found", "2", undefined],
  ])("is %s", async (_name, id, expected) => {
    const answerAs = (accountId: string) => () =>
      new Response(JSON.stringify({ id: accountId, displayName: "Sam" }));
    me = answerAs("1");
    const view = await openWithData();
    me = answerAs(id);

    pathname = "/calendar";
    view.rerender(reader());

    await vi.waitFor(() => expect(content()).not.toBeNull());
    expect(held()).toEqual(expected);
  });
});

test("says the server is starting up after five seconds", async () => {
  vi.useFakeTimers();
  const held = slowAnswer();
  await open();
  await act(() => vi.advanceTimersByTimeAsync(4999));
  expect(loading()).toBe("Loading…");

  await act(() => vi.advanceTimersByTimeAsync(1));

  expect(loading()).toBe("The server is starting up. This can take a minute.");
  await act(async () => held.resolve(account));
  vi.useRealTimers();
});
