// What the browser tests of CAL-02W cannot show, or cannot set up.
import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { OCCURRENCES_KEY } from "@/features/occurrences/occurrences";
import { newQueryClient } from "@/features/session/queryClient";
import { TodayPage } from "./TodayPage";

type Answer = () => Response | Promise<Response>;
let answers: Record<string, Answer>;
let asked: URL[];
let client: QueryClient;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status });
const offline: Answer = () => Promise.reject(new TypeError("Failed to fetch"));
const lecture = (title = "Java lecture", day = "04") => ({
  itemId: title,
  occurrenceKey: "once",
  type: "EVENT",
  title,
  categoryId: "7",
  startAt: `2027-01-${day}T09:00:00-05:00`,
  endAt: `2027-01-${day}T11:00:00-05:00`,
  startLocal: `2027-01-${day}T09:00`,
  endLocal: `2027-01-${day}T11:00`,
  timezone: "America/Toronto",
});
const events =
  (...list: ReturnType<typeof lecture>[]) =>
  () =>
    json(200, list);
const school = { id: "7", name: "School", color: "#2563eb" };

beforeEach(() => {
  vi.stubEnv("TZ", "America/Toronto");
  vi.setSystemTime(new Date(2027, 0, 4, 8));
  asked = [];
  client = newQueryClient();
  answers = {
    "/api/v1/occurrences": events(lecture()),
    "/api/v1/categories": () => json(200, [school]),
  };
  vi.stubGlobal("fetch", async (request: Request) => {
    const url = new URL(request.url);
    asked.push(url);
    return answers[url.pathname]!();
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const open = () =>
  render(
    <StrictMode>
      <QueryClientProvider client={client}>
        <TodayPage />
      </QueryClientProvider>
    </StrictMode>,
  );

const card = (title = "Java lecture") =>
  screen.findByRole("article", { name: new RegExp(title) });
const reads = () => asked.filter((url) => url.pathname.endsWith("occurrences"));
const focus = () =>
  act(async () => void window.dispatchEvent(new Event("focus")));

test("shows the date and asks for that one day", async () => {
  open();

  await card();
  expect(screen.getByRole("heading", { name: "Today" })).toBeDefined();
  expect(screen.getByText("Monday 4 January 2027").tagName).toBe("TIME");
  expect(Object.fromEntries(reads()[0]!.searchParams)).toEqual({
    from: "2027-01-04",
    to: "2027-01-05",
    zone: "America/Toronto",
  });
});

test("offers to add an event, saying only which page it was", () => {
  open();

  const link = screen.getByRole("link", { name: "Add event" });
  expect(link.getAttribute("href")).toBe("/events/new?from=today");
});

// A "+" left as it is would arrive as a space, and be refused.
test("percent-encodes the zone", async () => {
  vi.stubEnv("TZ", "Etc/GMT+12");
  open();

  await card();

  expect(reads()[0]!.search).toContain("zone=Etc%2FGMT%2B12");
});

test("says so when there are no events", async () => {
  answers["/api/v1/occurrences"] = events();
  open();

  expect(await screen.findByText("No events today.")).toBeDefined();
  expect(screen.queryByRole("list")).toBeNull();
});

test("keeps the last known events while reading again", async () => {
  open();
  await card();
  const held = Promise.withResolvers<Response>();
  answers["/api/v1/occurrences"] = () => held.promise;

  await focus();

  expect(reads()).toHaveLength(2);
  expect(await card()).toBeDefined();
  expect(screen.queryByText("Loading…")).toBeNull();
  held.resolve(json(200, [lecture(), lecture("Lab")]));
  expect(await card("Lab")).toBeDefined();
});

test("keeps them after a failed read too, and can try again", async () => {
  open();
  await card();
  answers["/api/v1/occurrences"] = offline;

  await focus();

  expect((await screen.findByRole("alert")).textContent).toContain(
    "Something went wrong.",
  );
  expect(await card()).toBeDefined();

  answers["/api/v1/occurrences"] = events(lecture("Lab"));
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));

  expect(await card("Lab")).toBeDefined();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(document.activeElement).toBe(
    screen.getByRole("heading", { name: "Today" }),
  );
});

test("does not claim there is nothing after a failed read", async () => {
  answers["/api/v1/occurrences"] = events();
  open();
  await screen.findByText("No events today.");
  answers["/api/v1/occurrences"] = offline;

  await focus();

  await screen.findByRole("alert");
  expect(screen.queryByText("No events today.")).toBeNull();
});

test.each([
  [
    "too many results",
    () => json(422, { code: "TOO_MANY_RESULTS", requestId: "req-7" }),
  ],
  ["a server error", () => json(500, { code: "INTERNAL", requestId: "req-7" })],
])("offers a retry, with the reference, on %s", async (_, answer) => {
  answers["/api/v1/occurrences"] = answer;
  open();

  expect((await screen.findByRole("alert")).textContent).toContain(
    "Reference: req-7",
  );
  expect(screen.getByRole("button", { name: "Try again" })).toBeDefined();
});

test("shows the events, and a retry, when categories cannot be read", async () => {
  answers["/api/v1/categories"] = offline;
  open();

  expect(await card()).toBeDefined();
  expect((await card()).textContent).not.toContain("School");
  await screen.findByRole("alert");

  answers["/api/v1/categories"] = () => json(200, [school]);
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));

  await screen.findByRole("article", { name: /School/ });
});

test("reads categories again on focus, for one made elsewhere", async () => {
  answers["/api/v1/categories"] = () => json(200, []);
  open();
  await card();
  answers["/api/v1/categories"] = () => json(200, [school]);

  await focus();

  expect(await screen.findByRole("article", { name: /School/ })).toBeDefined();
});

// The window can get focus back without the page ever having been hidden, and
// coming back to a tab raises both events.
test("asks once when both focus events arrive together", async () => {
  open();
  await card();
  answers["/api/v1/occurrences"] = () => new Promise<Response>(() => {});

  await focus();
  await act(
    async () => void window.dispatchEvent(new Event("visibilitychange")),
  );

  expect(reads()).toHaveLength(2);
});

// After travel. Their times would be wrong here, with nothing to show it.
test("drops times read for another zone, even if reading again fails", async () => {
  open();
  await card();

  vi.stubEnv("TZ", "America/Vancouver");
  vi.setSystemTime(new Date(2027, 0, 4, 8));
  answers["/api/v1/occurrences"] = offline;
  await focus();

  await screen.findByRole("alert");
  expect(screen.queryByText("Java lecture")).toBeNull();
  expect(reads().at(-1)!.searchParams.get("zone")).toBe("America/Vancouver");
});

test("after midnight, shows only the new day's events", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date(2027, 0, 4, 23, 59));
  open();
  await card();
  answers["/api/v1/occurrences"] = events(lecture("Lab", "05"));

  await act(() => vi.advanceTimersByTimeAsync(2 * 60_000));

  expect(await card("Lab")).toBeDefined();
  expect(screen.getByText("Tuesday 5 January 2027")).toBeDefined();
  const list = screen.getByRole("list", { name: "Today's events" });
  expect(within(list).getAllByRole("article")).toHaveLength(1);
  expect(reads().at(-1)!.searchParams.get("from")).toBe("2027-01-05");
  // Both days are kept under the shared key, so that saving refreshes them.
  expect(
    client.getQueryCache().findAll({ queryKey: OCCURRENCES_KEY }),
  ).toHaveLength(2);
});
