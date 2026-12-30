// What the browser tests of CAL-02W cannot show, or cannot set up.
import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { newQueryClient } from "@/features/session/queryClient";
import { CalendarPage } from "./CalendarPage";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
let query = "";
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(query),
}));

let asked: URL[];
let found: object[];

beforeEach(() => {
  vi.stubEnv("TZ", "America/Toronto");
  // A Wednesday.
  vi.setSystemTime(new Date(2027, 0, 6, 8));
  router.replace.mockReset();
  query = "";
  asked = [];
  found = [];
  vi.stubGlobal("fetch", async (request: Request) => {
    const url = new URL(request.url);
    asked.push(url);
    const body = url.pathname.endsWith("occurrences") ? found : [];
    return new Response(JSON.stringify(body), { status: 200 });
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
      <QueryClientProvider client={newQueryClient()}>
        <CalendarPage />
      </QueryClientProvider>
    </StrictMode>,
  );

const range = () => {
  const url = asked.find((one) => one.pathname.endsWith("occurrences"))!;
  return [url.searchParams.get("from"), url.searchParams.get("to")];
};
const heading = () =>
  screen.getByRole("heading", { level: 2 }).textContent ?? "";
const links = () =>
  within(screen.getByRole("navigation", { name: "Week" }))
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"));

test("opens on this week, leaving the address alone", async () => {
  open();

  await screen.findByText("No events this week.");
  expect(range()).toEqual(["2027-01-04", "2027-01-11"]);
  expect(heading()).toBe("4 to 10 January 2027");
  expect(links()).toEqual([
    "/calendar?week=2026-12-28",
    "/calendar",
    "/calendar?week=2027-01-11",
  ]);
  expect(router.replace).not.toHaveBeenCalled();
});

test.each([
  ["week=2027-03-20", "2027-03-15", "/calendar?week=2027-03-15"],
  ["week=soon", "2027-01-04", "/calendar"],
  ["week=2027-02-30", "2027-01-04", "/calendar"],
  ["week=", "2027-01-04", "/calendar"],
])(
  "moves %j to %s, and says so in the address",
  async (address, monday, to) => {
    query = address;
    open();

    await screen.findByText("No events this week.");
    expect(range()[0]).toBe(monday);
    expect(router.replace).toHaveBeenCalledWith(to, { scroll: false });
  },
);

test("leaves a Monday in the address as it is", async () => {
  query = "week=2027-03-15";
  open();

  await screen.findByText("No events this week.");
  expect(router.replace).not.toHaveBeenCalled();
});

test("offers to add an event, saying only which page it was", () => {
  open();

  const link = screen.getByRole("link", { name: "Add event" });
  expect(link.getAttribute("href")).toBe("/events/new?from=calendar");
});

test("has seven labelled lists, each day's events in the order given", async () => {
  const at = (title: string, start: string, end: string) => ({
    itemId: title,
    occurrenceKey: "once",
    type: "EVENT",
    title,
    categoryId: null,
    startAt: `${start}:00-05:00`,
    endAt: `${end}:00-05:00`,
    startLocal: start,
    endLocal: end,
    timezone: "America/Toronto",
  });
  found = [
    at("First", "2027-01-04T09:00", "2027-01-04T09:30"),
    // Longer, so it is placed first, and still listed second.
    at("Second", "2027-01-04T09:00", "2027-01-04T12:00"),
  ];
  open();

  await screen.findByRole("article", { name: /First/ });
  const lists = screen.getAllByRole("list");
  expect(lists.map((list) => list.getAttribute("aria-label"))).toEqual([
    "Monday 4 January",
    "Tuesday 5 January",
    "Wednesday 6 January",
    "Thursday 7 January",
    "Friday 8 January",
    "Saturday 9 January",
    "Sunday 10 January",
  ]);
  expect(
    within(lists[0]!)
      .getAllByRole("article")
      .map((one) => one.getAttribute("aria-label")),
  ).toEqual([
    "First, Monday 4 January, 09:00–09:30",
    "Second, Monday 4 January, 09:00–12:00",
  ]);
  expect(lists[1]!.textContent).toBe("No events");
  const today = screen.getByRole("heading", { name: "Wed 6 Jan" });
  expect(today.getAttribute("aria-current")).toBe("date");
});
