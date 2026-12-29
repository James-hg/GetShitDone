import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { LoginPage } from "./LoginPage";

const replace = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

let answer: () => Response | Promise<Response>;
let bodies: unknown[] = [];

const ok = () => new Response("{}", { status: 200 });
const problem = (status: number, code: string, headers = {}) =>
  new Response(JSON.stringify({ status, code, requestId: "req-1" }), {
    status,
    headers,
  });

beforeEach(() => {
  replace.mockReset();
  bodies = [];
  answer = ok;
  document.cookie = "csrf=abc";
  vi.stubGlobal("fetch", async (request: Request) => {
    bodies.push(await request.json());
    return answer();
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  document.cookie = "csrf=; max-age=0";
});

function open(address = "/login") {
  window.history.replaceState(null, "", address);
  render(
    <StrictMode>
      <LoginPage />
    </StrictMode>,
  );
}

const email = () => screen.getByLabelText("Email");
const password = () => screen.getByLabelText("Password");
const button = () => screen.getByRole("button");

async function logInAs(
  address = "sam@example.com",
  secret = "seven quiet otters",
) {
  fireEvent.change(email(), { target: { value: address } });
  fireEvent.change(password(), { target: { value: secret } });
  await userEvent.click(button());
}

const alertText = async () => (await screen.findByRole("alert")).textContent;

test("helps password managers", () => {
  open();

  expect(email().getAttribute("autocomplete")).toBe("username");
  expect(password().getAttribute("autocomplete")).toBe("current-password");
});

test("only checks that the fields are not empty", async () => {
  open();
  await userEvent.click(button());

  expect(screen.getByText("Enter your email address")).toBeDefined();
  expect(screen.getByText("Enter your password")).toBeDefined();
  expect(document.activeElement).toBe(email());
  expect(bodies).toEqual([]);

  await logInAs("not an address", "x");

  expect(bodies).toEqual([{ email: "not an address", password: "x" }]);
});

test.each([
  ["/login", "/"],
  ["/login?next=%2Fcalendar", "/calendar"],
  ["/login?next=%2F%2Fexample.com", "/"],
])("after logging in from %s, goes to %s", async (address, target) => {
  open(address);
  await logInAs();

  await vi.waitFor(() => expect(replace).toHaveBeenCalledWith(target));
});

describe("a failure", () => {
  test("for a wrong password says so and keeps what was typed", async () => {
    open();
    answer = () => problem(401, "BAD_CREDENTIALS");
    await logInAs();

    expect(await alertText()).toBe("The email or password is wrong.");
    expect(email()).toHaveProperty("value", "sam@example.com");
    expect(replace).not.toHaveBeenCalled();
  });

  test.each([
    ["900", "Try again in 15 minutes."],
    ["61", "Try again in 2 minutes."],
    ["60", "Try again in 1 minute."],
    ["59", "Try again in 59 seconds."],
    ["1", "Try again in 1 second."],
    ["soon", "Wait a few minutes and try again."],
    [undefined, "Wait a few minutes and try again."],
  ])("after too many, with Retry-After %s", async (seconds, advice) => {
    open();
    answer = () =>
      problem(
        429,
        "TOO_MANY_ATTEMPTS",
        seconds ? { "Retry-After": seconds } : {},
      );
    await logInAs();

    expect(await alertText()).toBe(`Too many failed attempts. ${advice}`);
  });

  test.each([
    ["an unknown code", () => problem(503, "SOMETHING_NEW"), "req-1"],
    ["a proxy", () => new Response("Bad gateway", { status: 502 }), ""],
    [
      "no connection",
      () => Promise.reject(new TypeError("Failed to fetch")),
      "",
    ],
  ])("from %s is general", async (_name, response, reference) => {
    open();
    answer = response;
    await logInAs();

    expect(await alertText()).toBe(
      `Something went wrong. Check your connection and try again.${
        reference && ` Reference: ${reference}`
      }`,
    );
    expect(replace).not.toHaveBeenCalled();
  });
});

test("sends once, and says the server is starting after 5 seconds", async () => {
  open();
  fireEvent.change(email(), { target: { value: "sam@example.com" } });
  fireEvent.change(password(), { target: { value: "seven quiet otters" } });
  const held = Promise.withResolvers<Response>();
  answer = () => held.promise;
  vi.useFakeTimers();

  await act(async () => {
    button().click();
    button().click();
  });
  await act(() => vi.advanceTimersByTimeAsync(5000));
  expect(screen.getByRole("status").textContent).toContain("starting up");
  await act(async () => held.resolve(ok()));
  await act(async () => button().click());

  expect(bodies).toHaveLength(1);
  expect(replace).toHaveBeenCalledOnce();
});
