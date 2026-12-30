// What the browser tests of CAL-01W cannot show, or cannot set up.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { OCCURRENCES_KEY } from "@/features/occurrences/occurrences";
import { newQueryClient } from "@/features/session/queryClient";
import { NewEventPage } from "./NewEventPage";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
let query = "";
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(query),
}));

type Answer = (request: Request) => Response | Promise<Response>;
let answers: Record<string, Answer>;
let posted: { key: string | null; body: unknown }[];
let client: QueryClient;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status });
// As much of the saved item as the page reads.
const saved: Answer = () =>
  json(201, {
    id: "1",
    title: "Java lecture",
    allDay: false,
    startDate: null,
    endDate: null,
    timezone: "America/Vancouver",
    startLocal: "2027-01-04T09:00",
    endLocal: "2027-01-04T10:00",
  });
const offline: Answer = () => Promise.reject(new TypeError("Failed to fetch"));
const alreadySaved: Answer = () => json(409, { code: "ALREADY_SAVED" });
const school = { id: "7", name: "School" };

beforeEach(() => {
  query = "";
  posted = [];
  router.replace.mockReset();
  client = newQueryClient();
  answers = {
    "GET /api/v1/preferences": () =>
      json(200, { timezone: "America/Vancouver" }),
    "GET /api/v1/categories": () => json(200, [school]),
    "POST /api/v1/items": saved,
  };
  document.cookie = "csrf=abc";
  vi.stubGlobal("fetch", async (request: Request) => {
    const call = `${request.method} ${new URL(request.url).pathname}`;
    if (request.method === "POST") {
      posted.push({
        key: request.headers.get("Idempotency-Key"),
        body: await request.clone().json(),
      });
    }
    return answers[call]!(request);
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.cookie = "csrf=; max-age=0";
});

const page = () => (
  <StrictMode>
    <QueryClientProvider client={client}>
      <NewEventPage />
    </QueryClientProvider>
  </StrictMode>
);

async function open() {
  const view = render(page());
  await screen.findByRole("button", { name: "Save" });
  return view;
}

const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const set = (label: string, value: string) =>
  fireEvent.change(field(label), { target: { value } });
const times = () =>
  ["Start date", "Start time", "End date", "End time"].map(
    (label) => field(label).value,
  );
const save = () =>
  userEvent.click(screen.getByRole("button", { name: "Save" }));

async function fill(title = "Java lecture") {
  await userEvent.type(field("Title"), title);
  set("Start date", "2027-01-06");
  set("Start time", "09:00");
}

test("keeps the length while the start moves, also across days", async () => {
  await open();
  set("Start date", "2027-01-04");
  set("Start time", "09:00");
  set("End time", "11:00");

  set("Start date", "2027-01-31");
  set("Start time", "23:00");

  expect(times()).toEqual(["2027-01-31", "23:00", "2027-02-01", "01:00"]);
});

test("moves the end with a start that nobody has changed the end of", async () => {
  await open();
  set("Start date", "2027-01-04");

  set("Start time", "14:30");

  expect(times()).toEqual(["2027-01-04", "14:30", "2027-01-04", "15:30"]);
});

test("keeps the length through a half typed date or time", async () => {
  await open();
  set("Start date", "2027-01-04");
  set("Start time", "09:00");
  set("End time", "11:00");

  // What a browser reports while a field is being typed.
  set("Start time", "");
  set("Start time", "13:00");
  set("Start date", "0002-01-04");
  set("Start date", "2027-01-05");

  expect(times()).toEqual(["2027-01-05", "13:00", "2027-01-05", "15:00"]);
});

const leave = (label: string) => fireEvent.blur(field(label));

test.each([
  ["before the start", "End time", "08:00"],
  ["the same as the start", "End time", "09:00"],
  ["an empty time", "End time", ""],
  ["an empty date", "End date", ""],
])("leaves an end that is %s where it was put", async (_, label, value) => {
  await open();
  set("Start date", "2027-01-04");
  set("Start time", "09:00");
  set(label, value);
  leave(label);
  const end = times().slice(2);

  set("Start date", "2027-02-10");
  set("Start time", "13:00");

  expect(times().slice(2)).toEqual(end);
});

test("keeps the length again once the start is back before the end", async () => {
  await open();
  set("Start date", "2027-01-04");
  set("Start time", "09:00");
  set("End time", "08:00");

  set("Start time", "06:00");
  leave("Start time");
  expect(field("End time").value).toBe("08:00");
  set("Start time", "13:00");

  expect(times()).toEqual(["2027-01-04", "13:00", "2027-01-04", "15:00"]);
});

test("takes no length from a start that is still being typed", async () => {
  await open();
  set("Start date", "2027-01-04");
  set("Start time", "09:00");
  set("End time", "08:00");

  // The year, one digit at a time.
  for (const year of ["0002", "0020", "0202", "2027"]) {
    set("Start date", `${year}-01-04`);
  }

  expect(times()).toEqual(["2027-01-04", "09:00", "2027-01-04", "08:00"]);
});

test("sends a new key from a new form, and the same one from the same", async () => {
  answers["POST /api/v1/items"] = offline;
  const first = await open();
  await fill();
  await save();
  await save();
  first.unmount();
  await open();
  await fill();
  await save();

  const [one, again, other] = posted.map((sent) => sent.key);
  expect(one).toMatch(/^[0-9a-f-]{36}$/);
  expect(again).toBe(one);
  expect(other).not.toBe(one);
});

test.each([
  ["preferences", { timezone: "Europe/Paris" }],
  ["categories", []],
])("does not start from an older copy of the %s", async (what, old) => {
  client.setQueryData([what], old);
  const held = Promise.withResolvers<Response>();
  const answer = answers[`GET /api/v1/${what}`]!;
  answers[`GET /api/v1/${what}`] = () => held.promise;
  render(page());
  await act(async () => {});
  expect(screen.queryByRole("button", { name: "Save" })).toBeNull();

  held.resolve(await answer(new Request("http://localhost")));
  await screen.findByRole("button", { name: "Save" });

  expect(field("Time zone").value).toBe("America/Vancouver");
  expect(screen.getByRole("option", { name: "School" })).toBeDefined();
});

test("offers a retry, not an older copy, when reading again fails", async () => {
  client.setQueryData(["preferences"], { timezone: "Europe/Paris" });
  const read = answers["GET /api/v1/preferences"]!;
  answers["GET /api/v1/preferences"] = offline;
  render(page());

  const retry = await screen.findByRole("button", { name: "Try again" });
  expect(screen.queryByRole("button", { name: "Save" })).toBeNull();

  answers["GET /api/v1/preferences"] = read;
  await userEvent.click(retry);

  await screen.findByRole("button", { name: "Save" });
  expect(field("Time zone").value).toBe("America/Vancouver");
});

test("sends no request without a date and time, and says which", async () => {
  await open();
  await fill();
  set("End time", "");

  await save();

  expect(posted).toEqual([]);
  expect(field("End time").getAttribute("aria-invalid")).toBe("true");
  expect(field("End date").getAttribute("aria-invalid")).toBeNull();
  expect(document.activeElement).toBe(field("End time"));
  expect(screen.getByText("Enter an end date and time")).toBeDefined();
  // Filling it in does not spread the complaint to the date.
  set("End time", "10:00");
  expect(field("End date").getAttribute("aria-invalid")).toBeNull();
});

test("marks every occurrences query out of date after saving", async () => {
  client.setQueryData([...OCCURRENCES_KEY, "2027-01-04", "2027-01-11"], []);
  client.setQueryData([...OCCURRENCES_KEY, "2027-01-11", "2027-01-18"], []);
  await open();
  await fill();

  await save();

  const queries = client.getQueryCache().findAll({ queryKey: OCCURRENCES_KEY });
  expect(queries.map((one) => one.state.isInvalidated)).toEqual([true, true]);
});

test.each([
  ["from=today", "/"],
  ["from=calendar", "/calendar?week=2027-01-04"],
  // Anything else is not an address to follow.
  ["from=https://example.com", "/"],
  ["from=%2Fsettings", "/"],
  ["", "/"],
])("after %j goes to %s", async (address, to) => {
  query = address;
  await open();
  await fill();

  await save();

  expect(router.replace.mock.calls).toEqual([[to]]);
});

test("does not pull back someone who left while it was saving", async () => {
  const held = Promise.withResolvers<Response>();
  answers["POST /api/v1/items"] = () => held.promise;
  const view = await open();
  await fill();
  await save();
  view.unmount();

  await act(async () => held.resolve(saved(new Request("http://localhost"))));

  expect(router.replace).not.toHaveBeenCalled();
  expect(client.getQueryData(["savedNotice", "today"])).toBeUndefined();
});

async function weekLink() {
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain(
    "An earlier version of this event was already saved.",
  );
  return screen.getByRole("link").getAttribute("href");
}

test("links to the week of the first attempt that got no answer", async () => {
  answers["POST /api/v1/items"] = offline;
  await open();
  await fill();
  await save();
  set("Start date", "2027-01-13");
  await save();
  set("Start date", "2027-01-20");
  answers["POST /api/v1/items"] = alreadySaved;

  await save();

  expect(await weekLink()).toBe("/calendar?week=2027-01-04");
  expect(router.replace).not.toHaveBeenCalled();
});

test.each([
  [
    "a proxy's server error",
    () => new Response("Internal Server Error", { status: 500 }),
    "/calendar?week=2027-01-04",
  ],
  [
    "the API's own server error",
    () => json(500, { code: "INTERNAL" }),
    "/calendar",
  ],
  ["a refusal", () => json(403, { code: "CSRF_INVALID" }), "/calendar"],
])("counts %s as an answer or not", async (_, answer, href) => {
  answers["POST /api/v1/items"] = answer;
  await open();
  await fill();
  await save();
  answers["POST /api/v1/items"] = alreadySaved;

  await save();

  expect(await weekLink()).toBe(href);
});

test("says an unknown failure with its reference, keeping what was typed", async () => {
  answers["POST /api/v1/items"] = () =>
    json(503, { code: "SOMETHING_NEW", requestId: "req-4" });
  await open();
  await fill("Kept");

  await save();

  expect((await screen.findByRole("alert")).textContent).toContain(
    "Reference: req-4",
  );
  expect(field("Title").value).toBe("Kept");
});

test("treats a refused field it does not show as a general failure", async () => {
  answers["POST /api/v1/items"] = () =>
    json(422, {
      code: "INVALID_FIELDS",
      requestId: "req-5",
      fieldErrors: [
        { field: "countsTowardWorkload", code: "UNKNOWN", message: "No" },
      ],
    });
  await open();
  await fill();

  await save();

  expect((await screen.findByRole("alert")).textContent).toContain("req-5");
});

test("shows a suggested time on another date in full", async () => {
  answers["POST /api/v1/items"] = () =>
    json(422, {
      code: "INVALID_FIELDS",
      fieldErrors: [
        {
          field: "endLocal",
          code: "TIME_DOES_NOT_EXIST",
          message: "Skipped",
          suggestion: "2027-01-07T00:30",
        },
      ],
    });
  await open();
  await fill();
  await save();

  await userEvent.click(
    await screen.findByRole("button", { name: "End at 2027-01-07 00:30" }),
  );

  expect(times().slice(2)).toEqual(["2027-01-07", "00:30"]);
  expect(document.activeElement).toBe(field("End time"));
  // The end was chosen, so its length now moves with the start.
  set("Start date", "2027-01-08");
  expect(times().slice(2)).toEqual(["2027-01-09", "00:30"]);
});

test("says after 5 seconds that the server is starting up", async () => {
  answers["POST /api/v1/items"] = () => new Promise<Response>(() => {});
  await open();
  await fill();
  vi.useFakeTimers();

  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await act(() => vi.advanceTimersByTimeAsync(5000));

  expect(screen.getByRole("status").textContent).toBe(
    "The server is starting up. This can take a minute.",
  );
});
