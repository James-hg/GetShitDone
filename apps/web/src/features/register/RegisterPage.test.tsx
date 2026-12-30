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
import { RegisterPage } from "./RegisterPage";

const replace = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

let answer: () => Response | Promise<Response>;
let loginAnswer: () => Response | Promise<Response>;
// What was sent to register, and to the login that follows it.
let bodies: unknown[] = [];
let logins: unknown[] = [];

const problem = (code: string, fieldErrors: object[] = []) =>
  new Response(
    JSON.stringify({ status: 422, code, fieldErrors, requestId: "req-1" }),
    { status: 422 },
  );
const created = () => new Response("{}", { status: 201 });

beforeEach(() => {
  replace.mockReset();
  bodies = [];
  logins = [];
  answer = created;
  loginAnswer = () => new Response("{}", { status: 200 });
  document.cookie = "csrf=abc";
  vi.stubGlobal("fetch", async (request: Request) => {
    const login = request.url.endsWith("/auth/login");
    (login ? logins : bodies).push(await request.json());
    return login ? loginAnswer() : answer();
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  document.cookie = "csrf=; max-age=0";
});

async function open(hash = "#invite=the-token") {
  window.history.replaceState(null, "", `/register${hash}`);
  render(
    <StrictMode>
      <RegisterPage />
    </StrictMode>,
  );
  // The address is read just after the first render.
  await act(async () => {});
}

const email = () => screen.getByLabelText("Email");
const displayName = () => screen.getByLabelText("Display name");
const password = () => screen.getByLabelText("Password");
const button = () => screen.getByRole("button");

function fill() {
  fireEvent.change(email(), { target: { value: "sam@example.com" } });
  fireEvent.change(displayName(), { target: { value: "Sam" } });
  fireEvent.change(password(), { target: { value: "seven quiet otters" } });
}

async function send() {
  await userEvent.click(button());
}

describe("the link", () => {
  test.each(["", "#invite=", "#something-else"])(
    "explains itself when opened with %j",
    async (hash) => {
      await open(hash);

      expect(screen.getByText(/You need an invitation link/)).toBeDefined();
      expect(screen.queryByRole("button")).toBeNull();
    },
  );

  test("takes the token out of the address and keeps it", async () => {
    await open();
    fill();
    await send();

    expect(window.location.href).not.toContain("the-token");
    expect(JSON.stringify([window.history.state, localStorage])).not.toContain(
      "the-token",
    );
    expect(bodies).toMatchObject([{ invitationToken: "the-token" }]);
  });

  test("starts afresh when another link is opened", async () => {
    await open();
    answer = () => problem("INVITATION_INVALID");
    fill();
    await send();
    await screen.findByRole("alert");

    await act(async () => {
      window.location.hash = "invite=second-token";
      await new Promise((resolve) => setTimeout(resolve));
    });
    expect(screen.queryByRole("alert")).toBeNull();
    fill();
    await send();

    expect(window.location.hash).toBe("");
    expect(bodies.at(-1)).toMatchObject({ invitationToken: "second-token" });
  });
});

describe("the fields", () => {
  test("help password managers and state the password rule", async () => {
    await open();

    expect(email().getAttribute("autocomplete")).toBe("email");
    expect(displayName().getAttribute("autocomplete")).toBe("name");
    expect(password().getAttribute("autocomplete")).toBe("new-password");
    const hint = password().getAttribute("aria-describedby");
    expect(document.getElementById(hint ?? "")?.textContent).toContain(
      "at least 15 characters",
    );
  });

  test("are only checked for being empty", async () => {
    await open();
    await send();

    expect(screen.getByText("Enter your email address")).toBeDefined();
    expect(screen.getByText("Enter a display name")).toBeDefined();
    expect(screen.getByText("Enter a password")).toBeDefined();
    expect(document.activeElement).toBe(email());
    expect(bodies).toEqual([]);

    await userEvent.type(email(), "not an address");
    await userEvent.type(displayName(), " ");
    await userEvent.type(password(), "x");
    await send();

    expect(bodies).toHaveLength(1);
  });

  test("can be pasted into", async () => {
    await open();
    await userEvent.click(password());
    await userEvent.paste("seven quiet otters");

    expect(password()).toHaveProperty("value", "seven quiet otters");
  });
});

describe("a failure", () => {
  test("shows every message for a field and focuses the first field", async () => {
    await open();
    answer = () =>
      problem("INVALID_FIELDS", [
        { field: "password", message: "Too short" },
        { field: "displayName", message: "Too long" },
        { field: "displayName", message: "Not allowed" },
      ]);
    fill();
    await send();

    expect(screen.getByText("Too long. Not allowed")).toBeDefined();
    expect(screen.getByText("Too short")).toBeDefined();
    expect(document.activeElement).toBe(displayName());
    expect(displayName().getAttribute("aria-invalid")).toBe("true");
    expect(email().getAttribute("aria-invalid")).toBeNull();
  });

  test.each([
    [
      "field errors for nothing on the form",
      () =>
        problem("INVALID_FIELDS", [{ field: "invitationToken", message: "?" }]),
      "Reference: req-1",
    ],
    [
      "an answer that is not from the API",
      () =>
        new Response("Internal Server Error", {
          status: 500,
          headers: { "X-Request-Id": "req-2" },
        }),
      "Reference: req-2",
    ],
    ["no request id", () => new Response("Bad gateway", { status: 502 }), ""],
    [
      "no connection",
      () => Promise.reject(new TypeError("Failed to fetch")),
      "",
    ],
  ])("is general for %s", async (_name, response, reference) => {
    await open();
    answer = response;
    fill();
    await send();

    expect((await screen.findByRole("alert")).textContent).toBe(
      `Something went wrong. Check your connection and try again.${
        reference && ` ${reference}`
      }`,
    );
  });
});

test("sends once, and says the server is starting after 5 seconds", async () => {
  await open();
  fill();
  const held = Promise.withResolvers<Response>();
  answer = () => held.promise;
  vi.useFakeTimers();
  const status = () => screen.getByRole("status").textContent;

  // Two presses before React has had a chance to redraw.
  await act(async () => {
    button().click();
    button().click();
  });
  await act(() => vi.advanceTimersByTimeAsync(4999));
  expect(status()).toBe("");
  await act(() => vi.advanceTimersByTimeAsync(1));
  expect(status()).toContain("starting up");
  await act(async () => button().click());
  expect(bodies).toHaveLength(1);

  // Once on the way to Today, another press must not register again.
  await act(async () => held.resolve(created()));
  await act(async () => button().click());
  expect(bodies).toHaveLength(1);
  expect(replace).toHaveBeenCalledExactlyOnceWith("/");
  expect(status()).toBe("");
});

describe("success", () => {
  test("logs in with the details just typed and opens Today", async () => {
    await open();
    fill();
    await send();

    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
    expect(logins).toEqual([
      { email: "sam@example.com", password: "seven quiet otters" },
    ]);
  });

  test.each([
    [
      "is refused",
      () =>
        new Response(JSON.stringify({ code: "BAD_CREDENTIALS" }), {
          status: 401,
        }),
    ],
    ["cannot be sent", () => Promise.reject(new TypeError("Failed to fetch"))],
  ])("goes to login if the automatic login %s", async (_name, response) => {
    await open();
    loginAnswer = response;
    fill();
    await send();

    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    expect(replace).toHaveBeenCalledOnce();
  });
});

describe("the time zone", () => {
  test("is shown and sent", async () => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    await open();

    expect(
      screen.getByText(
        `Time zone: ${zone}. You can change it later in Settings.`,
      ),
    ).toBeDefined();
    fill();
    await send();

    expect(bodies).toMatchObject([{ timezone: zone }]);
  });

  test("shows the server's message about it", async () => {
    await open();
    answer = () =>
      problem("INVALID_FIELDS", [
        { field: "timezone", message: "This time zone is not known" },
      ]);
    fill();
    await send();

    expect((await screen.findByRole("alert")).textContent?.trim()).toBe(
      "This time zone is not known",
    );
  });
});
