// CAL-07W acceptance cases 1 to 13, numbered as in the ticket.
import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test,
} from "@playwright/test";
import { has as seeded, type Seed } from "./seed";
import { signIn } from "./sign-in";
import { received, resetStub, stored, stubWill } from "./stub-control";

// Wednesday 6 January 2027, early in the morning.
const NOW = "2027-01-06T08:00:00-07:00";
const WIDE = { width: 1280, height: 800 };
const PHONE = { width: 375, height: 812 };
const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
const SCHOOL = "rgb(37, 99, 235)";

// The device is in Phoenix, on UTC-7 in every version of the time zone data.
// WebKit on Linux has older data, where Vancouver is UTC-8 in January.
const ZONE = "America/Phoenix";

test.use({ timezoneId: ZONE, viewport: WIDE });

test.beforeEach(async ({ request }) => {
  await resetStub(request);
});

// Items are in the device's zone unless they say otherwise.
const has = (request: APIRequestContext, ...seeds: Seed[]) =>
  seeded(request, ...seeds.map((seed) => ({ zone: ZONE, ...seed })));

// An event of an hour, on a day.
const at = (title: string, date: string, from = "09:00"): Seed => ({
  title,
  start: `${date}T${from}`,
  end: `${date}T${String(Number(from.slice(0, 2)) + 1).padStart(2, "0")}:00`,
});

const allDay = (title: string, first: string, after: string): Seed => ({
  title,
  days: [first, after],
});

// As the app names them, worked out here without it.
function dayName(date: Date) {
  const month = date.toLocaleString("en-GB", {
    month: "long",
    timeZone: "UTC",
  });
  return `${WEEKDAYS[(date.getUTCDay() + 6) % 7]} ${date.getUTCDate()} ${month}`;
}

function daysFrom(first: string, count: number) {
  return Array.from({ length: count }, (_, days) => {
    const date = new Date(`${first}T00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return dayName(date);
  });
}

const heading = (page: Page, name: string) =>
  page.getByRole("heading", { name, exact: true });
const period = (page: Page) => page.getByRole("heading", { level: 2 });
const nav = (page: Page, name: string) =>
  page.getByRole("navigation", { name, exact: true });
const views = (page: Page, name: string) =>
  nav(page, "View").getByRole("link", { name, exact: true });
const step = (page: Page, view: string, name: string) =>
  nav(page, view).getByRole("link", { name, exact: true });
const list = (page: Page, name: string) =>
  page.getByRole("list", { name, exact: true });
const month = (page: Page) => page.getByRole("table");
// A day of the month, by its date, with whatever follows in its name.
const cell = (page: Page, date: string) =>
  month(page).getByRole("link", { name: new RegExp(`^${date}(,|$)`) });
const link = (page: Page, title: string) =>
  page.getByRole("main").getByRole("link", { name: new RegExp(`^${title},`) });
const field = (page: Page, label: string) =>
  page.getByLabel(label, { exact: true });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const addLink = (page: Page) =>
  page.getByRole("link", { name: "Add", exact: true });
const marked = (page: Page) =>
  page.getByRole("main").locator('[aria-current="date"]');

async function start(page: Page, address?: string) {
  await page.clock.setFixedTime(NOW);
  await signIn(page);
  if (address) await page.goto(address);
}

const fitsAcross = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth <=
      document.documentElement.clientWidth,
  );

const reads = async (page: Page) =>
  (await received(page.request))
    .map((one) => new URL(one.path, "http://stub"))
    .filter((one) => one.pathname.endsWith("/occurrences"))
    .map((one) => [one.searchParams.get("from"), one.searchParams.get("to")]);

// --- 1: every kind ------------------------------------------------------------

const EVERY_KIND: Seed[] = [
  at("Lecture", "2027-01-06", "09:00"),
  { ...at("Study", "2027-01-06", "11:00"), type: "WORK_BLOCK" },
  { ...at("Rest", "2027-01-06", "13:00"), type: "FREE_BLOCK" },
  { title: "Rent", type: "REMINDER", start: "2027-01-06T15:00" },
  allDay("Holiday", "2027-01-06", "2027-01-07"),
];
const TITLES = ["Holiday", "Lecture", "Study", "Rest", "Rent"];

for (const [name, size] of [
  ["wide", WIDE],
  ["375 px wide", PHONE],
] as const) {
  test.describe(name, () => {
    test.use({ viewport: size });

    test("1: Day and Week show each kind once", async ({ page, request }) => {
      await has(request, ...EVERY_KIND);
      await start(page, "/calendar?day=2027-01-06");

      for (const view of ["Day", "Week"]) {
        await views(page, view).click();
        for (const title of TITLES) {
          await expect(link(page, title)).toHaveCount(1);
        }
        await expect(
          list(page, "Wednesday 6 January").getByRole("link"),
        ).toHaveCount(4);
      }
    });
  });
}

test("1: Month shows each kind once, the last two behind '2 more'", async ({
  page,
  request,
}) => {
  await has(request, ...EVERY_KIND);
  await start(page, "/calendar?month=2027-01");

  for (const title of TITLES.slice(0, 3)) {
    await expect(link(page, title)).toHaveCount(1);
  }
  await expect(link(page, "Rent")).toHaveCount(0);
  await month(page)
    .getByRole("link", { name: "2 more on Wednesday 6 January" })
    .click();
  await expect(link(page, "Rent")).toHaveCount(1);

  await page.setViewportSize(PHONE);
  await views(page, "Month").click();
  await expect(cell(page, "Wednesday 6 January")).toHaveAccessibleName(
    "Wednesday 6 January, 5 items",
  );
});

// --- 2: four, five and six weeks ----------------------------------------------

for (const [address, title, first, rows] of [
  ["2027-02", "February 2027", "2027-02-01", 4],
  ["2027-01", "January 2027", "2026-12-28", 5],
  ["2027-08", "August 2027", "2027-07-26", 6],
] as const) {
  test(`2: ${title} is ${rows} weeks of the right dates`, async ({ page }) => {
    await start(page, `/calendar?month=${address}`);

    await expect(period(page)).toHaveText(title);
    await expect(month(page)).toHaveAccessibleName(title);
    await expect(month(page).getByRole("columnheader")).toHaveText(
      WEEKDAYS.map((name) => name.slice(0, 3)),
    );
    for (const [at_, name] of WEEKDAYS.entries()) {
      await expect(
        month(page).getByRole("columnheader").nth(at_),
      ).toHaveAccessibleName(name);
    }
    await expect(month(page).locator("tbody tr")).toHaveCount(rows);
    const dates = daysFrom(first, rows * 7);
    const cells = month(page).locator("tbody td");
    await expect(cells).toHaveText(dates.map((date) => date.split(" ")[1]!));
    for (const [at_, date] of dates.entries()) {
      await expect(cells.nth(at_).getByRole("link")).toHaveAccessibleName(date);
    }
    // One request, for just these days.
    expect((await reads(page)).at(-1)).toEqual([
      first,
      new Date(Date.parse(first) + rows * 7 * 86_400_000)
        .toISOString()
        .slice(0, 10),
    ]);
  });
}

test("a month is read in one request, and the days outside it work", async ({
  page,
  request,
}) => {
  await has(request, at("Early", "2026-12-30"));
  await start(page);
  const before = (await reads(page)).length;

  await page.goto("/calendar?month=2027-01");

  await expect(link(page, "Early")).toBeVisible();
  expect((await reads(page)).slice(before)).toEqual([
    ["2026-12-28", "2027-02-01"],
  ]);
  // Quieter than a day of the month, and still a day.
  const shade = (date: string) =>
    cell(page, date).evaluate(
      (element) => getComputedStyle(element.closest("td")!).backgroundColor,
    );
  expect(await shade("Wednesday 30 December")).not.toBe(
    await shade("Friday 1 January"),
  );
  await cell(page, "Wednesday 30 December").click();
  await expect(period(page)).toHaveText("Wednesday 30 December 2026");
  await expect(link(page, "Early")).toBeVisible();
});

// --- 3, 4: many on one day ----------------------------------------------------

const FIVE: Seed[] = [
  { ...at("One", "2027-01-05", "09:00"), category: "School" },
  at("Two", "2027-01-05", "10:00"),
  at("Three", "2027-01-05", "11:00"),
  at("Four", "2027-01-05", "12:00"),
  // Last by the server's order, and first on the day.
  { ...allDay("Whole", "2027-01-05", "2027-01-06"), category: "Health" },
];

test("3: a wide month shows three titles, all-day first, and '2 more'", async ({
  page,
  request,
}) => {
  await has(request, ...FIVE);
  await start(page, "/calendar?month=2027-01");

  const day = month(page).locator("td", {
    has: page.getByRole("link", { name: "Tuesday 5 January", exact: true }),
  });
  await expect(day.getByRole("listitem")).toHaveText(["Whole", "One", "Two"]);
  await expect(link(page, "One")).toHaveAccessibleName(
    "One, Tuesday 5 January, 09:00–10:00, School",
  );
  await expect(link(page, "One")).toHaveCSS("background-color", SCHOOL);

  const more = day.getByRole("link", { name: "2 more on Tuesday 5 January" });
  await expect(more).toHaveText("2 more");
  await more.click();

  await expect(page).toHaveURL("/calendar?day=2027-01-05");
  await expect(period(page)).toHaveText("Tuesday 5 January 2027");
  for (const title of ["Whole", "One", "Two", "Three", "Four"]) {
    await expect(link(page, title)).toBeVisible();
  }
});

test("3: a day's number opens it", async ({ page }) => {
  await start(page, "/calendar?month=2027-01");

  await cell(page, "Friday 15 January").click();

  await expect(page).toHaveURL("/calendar?day=2027-01-15");
  await expect(page.getByText("No events on this day.")).toBeVisible();
});

test.describe("on a phone", () => {
  test.use({ viewport: PHONE, hasTouch: true });

  test("4: a day has up to three dots, and is large enough to tap", async ({
    page,
    request,
  }) => {
    await has(request, ...FIVE, at("Solo", "2027-01-20"));
    await start(page, "/calendar?month=2027-01");

    const busy = cell(page, "Tuesday 5 January");
    await expect(busy).toHaveAccessibleName("Tuesday 5 January, 5 items");
    // Not hidden by a title: there are none.
    await expect(month(page)).not.toContainText("One");
    const dots = (date: string) =>
      cell(page, date)
        .locator("span > span")
        .evaluateAll((all) =>
          all.map((dot) => getComputedStyle(dot).backgroundColor),
        );
    // In the categories' colors, the all-day one first.
    expect(await dots("Tuesday 5 January")).toEqual([
      "rgb(21, 128, 61)",
      SCHOOL,
      "rgb(0, 0, 0)",
    ]);
    await expect(cell(page, "Wednesday 20 January")).toHaveAccessibleName(
      "Wednesday 20 January, 1 item",
    );
    expect(await dots("Wednesday 20 January")).toHaveLength(1);
    await expect(cell(page, "Thursday 21 January")).toHaveAccessibleName(
      "Thursday 21 January, no items",
    );
    expect(await dots("Thursday 21 January")).toHaveLength(0);

    expect(await fitsAcross(page)).toBe(true);
    for (const day of await month(page).getByRole("link").all()) {
      const box = (await day.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(24);
      expect(box.height).toBeGreaterThanOrEqual(24);
    }

    await busy.tap();
    await expect(page).toHaveURL("/calendar?day=2027-01-05");
    await expect(link(page, "Four")).toBeVisible();
    expect(await fitsAcross(page)).toBe(true);
  });

  test("the grid passes under the bar along the bottom", async ({
    page,
    request,
  }) => {
    await has(request, {
      title: "All day long",
      start: "2027-01-06T08:00",
      end: "2027-01-06T23:00",
    });
    await start(page, "/calendar?day=2027-01-06");
    await expect(link(page, "All day long")).toBeVisible();

    // Each link of the bar is what is on top where it stands.
    for (const name of ["Today", "Calendar", "Settings"]) {
      const onTop = await nav(page, "Main")
        .getByRole("link", { name, exact: true })
        .evaluate((element) => {
          const box = element.getBoundingClientRect();
          return element.contains(
            document.elementFromPoint(
              box.x + box.width / 2,
              box.y + box.height / 2,
            ),
          );
        });
      expect(onTop, name).toBe(true);
    }
  });

  test("Day is the grid of hours on a phone too", async ({ page, request }) => {
    await has(request, at("Lecture", "2027-01-06", "10:00"), ...FIVE);
    await start(page, "/calendar?day=2027-01-06");

    // Level with its hour, under the 08:00 that the grid opens at.
    const box = (await link(page, "Lecture").boundingBox())!;
    const ten = (await page.getByText("10:00", { exact: true }).boundingBox())!;
    expect(Math.abs(box.y - ten.y)).toBeLessThan(ten.height);
    expect(box.height).toBeCloseTo(64, 0);
    expect(box.width).toBeGreaterThan(250);
    expect(await fitsAcross(page)).toBe(true);

    // A week there stays a list.
    await views(page, "Week").click();
    await expect(page.getByText("10:00", { exact: true })).toBeHidden();
  });
});

// --- 5: moving about ----------------------------------------------------------

const AROUND: Seed[] = [
  at("Now", "2027-01-06"),
  at("Tomorrow", "2027-01-07"),
  at("Later", "2027-01-13"),
  at("Next", "2027-02-03"),
];

for (const [view, from, here, there] of [
  [
    "Day",
    { address: "day=2027-01-06", title: "Wednesday 6 January 2027" },
    "Now",
    {
      address: "day=2027-01-07",
      title: "Thursday 7 January 2027",
      item: "Tomorrow",
      previous: "day=2027-01-05",
    },
  ],
  [
    "Week",
    { address: "week=2027-01-04", title: "4 to 10 January 2027" },
    "Now",
    {
      address: "week=2027-01-11",
      title: "11 to 17 January 2027",
      item: "Later",
      previous: "week=2026-12-28",
    },
  ],
  [
    "Month",
    { address: "month=2027-01", title: "January 2027" },
    "Now",
    {
      address: "month=2027-02",
      title: "February 2027",
      item: "Next",
      previous: "month=2026-12",
    },
  ],
] as const) {
  test(`5: ${view} agrees with its address going about`, async ({
    page,
    request,
  }) => {
    await has(request, ...AROUND);
    await start(page, `/calendar?${from.address}`);
    const current = view === "Day" ? "Today" : `This ${view.toLowerCase()}`;
    const agrees = async (title: string, item: string) => {
      await expect(period(page)).toHaveText(title);
      await expect(link(page, item)).toBeVisible();
      await expect(views(page, view)).toHaveAttribute("aria-current", "page");
    };
    await agrees(from.title, here);

    await step(page, view, `Next ${view.toLowerCase()}`).click();
    await expect(page).toHaveURL(`/calendar?${there.address}`);
    await agrees(there.title, there.item);
    if (view !== "Month") await expect(link(page, here)).toHaveCount(0);

    await page.reload();
    await agrees(there.title, there.item);

    await page.goBack();
    await expect(page).toHaveURL(`/calendar?${from.address}`);
    await agrees(from.title, here);

    await page.goForward();
    await expect(page).toHaveURL(`/calendar?${there.address}`);
    await agrees(there.title, there.item);

    await step(page, view, current).click();
    await expect(page).toHaveURL(
      view === "Week" ? "/calendar" : `/calendar?${from.address}`,
    );
    await agrees(from.title, here);

    await step(page, view, `Previous ${view.toLowerCase()}`).click();
    await expect(page).toHaveURL(`/calendar?${there.previous}`);
  });
}

// --- 6: keeping the place -----------------------------------------------------

test("6: Day from this week is today, and from the next is its Monday", async ({
  page,
}) => {
  await start(page, "/calendar");

  await views(page, "Day").click();
  await expect(page).toHaveURL("/calendar?day=2027-01-06");

  await views(page, "Week").click();
  await expect(page).toHaveURL("/calendar");
  await step(page, "Week", "Next week").click();
  await views(page, "Day").click();
  await expect(page).toHaveURL("/calendar?day=2027-01-11");
});

for (const [from, view, to] of [
  // Today is in view.
  ["month=2027-01", "Day", "/calendar?day=2027-01-06"],
  ["month=2027-01", "Week", "/calendar"],
  ["day=2027-01-06", "Month", "/calendar?month=2027-01"],
  // It is not: the first day in view, and for a month its first.
  ["month=2027-02", "Day", "/calendar?day=2027-02-01"],
  ["month=2027-03", "Week", "/calendar?week=2027-03-01"],
  ["month=2027-08", "Day", "/calendar?day=2027-08-01"],
  ["week=2027-03-29", "Month", "/calendar?month=2027-03"],
  ["day=2027-03-17", "Week", "/calendar?week=2027-03-15"],
  ["day=2027-03-17", "Month", "/calendar?month=2027-03"],
] as const) {
  test(`6: ${view} from ${from} keeps the place`, async ({ page }) => {
    await start(page, `/calendar?${from}`);

    await views(page, view).click();

    await expect(page).toHaveURL(to);
  });
}

// --- 7: back from an item -----------------------------------------------------

async function move(page: Page, date: string) {
  await field(page, "Start date").fill(date);
  await button(page, "Save").click();
}

test("7: moved to another month from Month, which shows it, with Undo", async ({
  page,
  request,
}) => {
  await has(request, at("Lecture", "2027-01-06"));
  await start(page, "/calendar?month=2027-01");
  await link(page, "Lecture").click();
  await expect(page).toHaveURL(/\?from=calendar&month=2027-01$/);

  await move(page, "2027-03-10");

  await expect(page).toHaveURL("/calendar?month=2027-03");
  await expect(cell(page, "Wednesday 10 March")).toBeVisible();
  await expect(link(page, "Lecture")).toHaveAccessibleName(
    /Wednesday 10 March/,
  );
  await button(page, "Undo").click();
  await expect(link(page, "Lecture")).toHaveCount(0);
  await expect(page).toHaveURL("/calendar?month=2027-03");
  await step(page, "Month", "This month").click();
  await expect(link(page, "Lecture")).toHaveAccessibleName(
    /Wednesday 6 January/,
  );
});

test("7: a day outside the month is kept unless the item is moved", async ({
  page,
  request,
}) => {
  await has(request, at("Early", "2026-12-30"));
  await start(page, "/calendar?month=2027-01");
  await link(page, "Early").click();
  await field(page, "Title").fill("Earlier");
  await button(page, "Save").click();

  await expect(page).toHaveURL("/calendar?month=2027-01");
  await expect(link(page, "Earlier")).toBeVisible();
});

for (const [from, to, back] of [
  ["day=2027-01-06", "2027-01-08", "day=2027-01-08"],
  ["week=2027-01-04", "2027-01-08", "week=2027-01-04"],
  ["week=2027-01-04", "2027-01-19", "week=2027-01-18"],
  ["month=2027-01", "2027-01-19", "month=2027-01"],
] as const) {
  test(`7: from ${from}, moved to ${to}, returns to ${back}`, async ({
    page,
    request,
  }) => {
    await has(request, at("Lecture", "2027-01-06"));
    await start(page, `/calendar?${from}`);
    await link(page, "Lecture").click();

    await move(page, to);

    await expect(page).toHaveURL(`/calendar?${back}`);
    await expect(link(page, "Lecture")).toBeVisible();
  });
}

test("7: an item over several days stays while one of them is shown", async ({
  page,
  request,
}) => {
  await has(request, allDay("Trip", "2027-01-05", "2027-01-08"));
  await start(page, "/calendar?day=2027-01-07");
  await link(page, "Trip").click();
  // It still runs to the 7th.
  await field(page, "First day").fill("2027-01-06");
  await field(page, "Last day").fill("2027-01-07");
  await button(page, "Save").click();

  await expect(page).toHaveURL("/calendar?day=2027-01-07");
  await expect(link(page, "Trip")).toBeVisible();
});

test("7: deleting returns to the same day, and Undo works there", async ({
  page,
  request,
}) => {
  await has(request, at("Lecture", "2027-01-13"));
  await start(page, "/calendar?day=2027-01-13");
  await link(page, "Lecture").click();

  await button(page, "Delete").click();

  await expect(page).toHaveURL("/calendar?day=2027-01-13");
  await expect(page.getByText("No events on this day.")).toBeVisible();
  await button(page, "Undo").click();
  await expect(link(page, "Lecture")).toBeVisible();
});

test.describe("on a device in Toronto", () => {
  test.use({ timezoneId: "America/Toronto" });

  // 22:00 on Wednesday in Vancouver is Thursday here.
  const late: Seed = {
    title: "Call",
    start: "2027-01-06T22:00",
    end: "2027-01-06T22:30",
    zone: "America/Vancouver",
  };

  test("7: a moved item from another zone is found on its day here", async ({
    page,
    request,
  }) => {
    await has(request, late);
    await start(page, "/calendar?day=2027-01-07");
    await link(page, "Call").click();

    // Its own date, on its own clock.
    await move(page, "2027-01-12");

    await expect(page).toHaveURL("/calendar?day=2027-01-13");
    await expect(link(page, "Call")).toBeVisible();
  });

  test("7: moved so that it is still shown here, it stays", async ({
    page,
    request,
  }) => {
    await has(request, late);
    await start(page, "/calendar?day=2027-01-07");
    await link(page, "Call").click();
    await field(page, "Start time").fill("23:00");
    await button(page, "Save").click();

    await expect(page).toHaveURL("/calendar?day=2027-01-07");
    await expect(link(page, "Call")).toBeVisible();
  });
});

// --- adding -------------------------------------------------------------------

test("Add from a day starts on that day, and returns to it", async ({
  page,
}) => {
  await start(page, "/calendar?day=2027-02-10");
  await addLink(page).click();
  await expect(field(page, "Start date")).toHaveValue("2027-02-10");

  await field(page, "Title").fill("Lab");
  await button(page, "Save").click();

  await expect(page).toHaveURL("/calendar?day=2027-02-10");
  await expect(link(page, "Lab")).toBeVisible();
  await expect(page.getByRole("status").first()).toHaveText("Lab was saved.");
});

test("Add from a day, given another date, opens that day", async ({ page }) => {
  await start(page, "/calendar?day=2027-02-10");
  await addLink(page).click();
  await field(page, "Title").fill("Lab");
  await move(page, "2027-02-12");

  await expect(page).toHaveURL("/calendar?day=2027-02-12");
});

test("Add from a month returns to the month of what was added", async ({
  page,
}) => {
  await start(page, "/calendar?month=2027-02");
  await addLink(page).click();
  await field(page, "Title").fill("Lab");
  await move(page, "2027-02-10");

  await expect(page).toHaveURL("/calendar?month=2027-02");
  await expect(link(page, "Lab")).toBeVisible();
});

// --- 8: over the end of a month -----------------------------------------------

test("8: an event past midnight on 31 January is on both days", async ({
  page,
  request,
}) => {
  await has(request, {
    title: "Night",
    start: "2027-01-31T23:00",
    end: "2027-02-01T01:00",
  });
  await start(page);

  for (const [address, date] of [
    ["month=2027-01", "Sunday 31 January"],
    ["month=2027-02", "Monday 1 February"],
    ["day=2027-01-31", "Sunday 31 January"],
    ["day=2027-02-01", "Monday 1 February"],
  ]) {
    await page.goto(`/calendar?${address}`);
    await expect(link(page, "Night")).toHaveAccessibleName(
      new RegExp(`^Night, ${date},`),
    );
  }
});

// --- 9: addresses -------------------------------------------------------------

test("9: a link with a week in it still works", async ({ page }) => {
  await start(page, "/calendar?week=2027-03-17");

  await expect(page).toHaveURL("/calendar?week=2027-03-15");
  await expect(period(page)).toHaveText("15 to 21 March 2027");
});

for (const query of [
  "day=soon",
  "day=2027-02-30",
  "day=",
  "month=2027-13",
  "month=2027-1",
  "month=2027-01-04",
  "week=",
  "day=2027-02-01&month=2027-03",
  "week=2027-02-01&day=2027-02-01",
  "day=2027-02-01&day=2027-02-02",
  "month=0000-01",
]) {
  test(`9: ${query} shows this week`, async ({ page }) => {
    await start(page, `/calendar?${query}`);

    await expect(page).toHaveURL("/calendar");
    await expect(period(page)).toHaveText("4 to 10 January 2027");
    await expect(views(page, "Week")).toHaveAttribute("aria-current", "page");
  });
}

// --- 10: midnight -------------------------------------------------------------

for (const [address, before, after] of [
  ["month=2027-01", "Wednesday 6 January", "Thursday 7 January"],
  ["week=2027-01-04", "Wed 6 Jan", "Thu 7 Jan"],
  ["day=2027-01-07", null, "Thu 7 Jan"],
] as const) {
  test(`10: today's mark moves at midnight in ${address}`, async ({ page }) => {
    await page.clock.install({ time: new Date("2027-01-06T23:58:00-07:00") });
    await signIn(page);
    await page.goto(`/calendar?${address}`);
    const names = async () =>
      Promise.all(
        (await marked(page).all()).map(
          async (one) =>
            (await one.getAttribute("aria-label"))?.split(",")[0] ??
            (await one.textContent()),
        ),
      );
    await expect(period(page)).toBeVisible();
    await expect.poll(names).toEqual(before ? [before] : []);

    await page.clock.fastForward("03:00");

    await expect.poll(names).toEqual([after]);
    // More than a color.
    const mark = marked(page);
    await expect(
      address.startsWith("month") ? mark.locator("span").first() : mark,
    ).toHaveCSS("font-weight", "700");
  });
}

test("10: the month's mark moves on a phone too", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.clock.install({ time: new Date("2027-01-06T23:58:00-07:00") });
  await signIn(page);
  await page.goto("/calendar?month=2027-01");
  await expect(marked(page)).toHaveAccessibleName(/^Wednesday 6 January/);

  await page.clock.fastForward("03:00");

  await expect(marked(page)).toHaveAccessibleName(/^Thursday 7 January/);
});

// --- 11: failures -------------------------------------------------------------

for (const address of ["day=2027-01-06", "month=2027-01"]) {
  test(`11: a failed read of ${address} can be tried again`, async ({
    page,
    request,
  }) => {
    await has(request, at("Lecture", "2027-01-06"));
    await start(page);
    await stubWill(request, { occurrences: "fails" });
    await page.goto(`/calendar?${address}`);
    await expect(page.getByRole("main").getByRole("alert")).toContainText(
      "Something went wrong.",
    );

    await stubWill(request, { occurrences: "ok" });
    await button(page, "Try again").click();

    await expect(link(page, "Lecture")).toBeVisible();
    await expect(heading(page, "Calendar")).toBeFocused();
  });
}

for (const [address, message, way, to] of [
  [
    "month=2027-02",
    "There are too many items to show a whole month. Try Week.",
    "Show week",
    "/calendar?week=2027-02-01",
  ],
  [
    "week=2027-02-01",
    "There are too many items to show a whole week. Try Day.",
    "Show day",
    "/calendar?day=2027-02-01",
  ],
  ["day=2027-02-01", "There are too many items on this day to show.", "", ""],
] as const) {
  test(`11: too many results for ${address} say what would help`, async ({
    page,
    request,
  }) => {
    await start(page);
    await stubWill(request, { occurrences: "tooMany" });
    await page.goto(`/calendar?${address}`);

    const alert = page.getByRole("main").getByRole("alert");
    await expect(alert).toContainText(message);
    await expect(button(page, "Try again")).toBeVisible();
    if (!way) return;
    await stubWill(request, { occurrences: "ok" });
    await alert.getByRole("link", { name: way }).click();
    await expect(page).toHaveURL(to);
    await expect(alert).toHaveCount(0);
  });
}

// --- 12: a keyboard, and a screen reader --------------------------------------

// The names of what Tab reaches in the month, from its first link on. Plain
// Tab: Safari reaches a link with it only if the link says it may be, where
// Option+Tab would reach every link whatever it says.
async function tabbed(page: Page, count: number) {
  const names = [];
  await month(page).getByRole("link").first().focus();
  for (let at_ = 0; at_ < count; at_++) {
    if (at_ > 0) await page.keyboard.press("Tab");
    names.push(await page.locator(":focus").getAttribute("aria-label"));
  }
  return names;
}

test("12: a keyboard reaches every day and item of a month, in order", async ({
  page,
  request,
}) => {
  await has(request, ...FIVE);
  await start(page, "/calendar?month=2027-02");
  // From the choice of month before it, without a click.
  await step(page, "Month", "Previous month").focus();
  await page.keyboard.press("Enter");
  await expect(period(page)).toHaveText("January 2027");

  const dates = daysFrom("2026-12-28", 35);
  const expected = dates.flatMap((date) =>
    date === "Tuesday 5 January"
      ? [
          date,
          `Whole, ${date}, All day, Health`,
          `One, ${date}, 09:00–10:00, School`,
          `Two, ${date}, 10:00–11:00`,
          `2 more on ${date}`,
        ]
      : [date],
  );
  expect(await tabbed(page, expected.length)).toEqual(expected);

  await month(page)
    .getByRole("link", { name: "2 more on Tuesday 5 January" })
    .focus();
  await page.keyboard.press("Enter");
  await expect(period(page)).toHaveText("Tuesday 5 January 2027");
});

test("12: a screen reader has the month as a table with weekdays", async ({
  page,
  request,
}) => {
  await has(request, at("Lecture", "2027-02-02"));
  await start(page, "/calendar?month=2027-02");

  await expect(month(page)).toMatchAriaSnapshot(`
    - table "February 2027":
      - rowgroup:
        - row:
          - columnheader "Monday"
          - columnheader "Tuesday"
      - rowgroup:
        - row:
          - cell "Monday 1 February":
            - link "Monday 1 February"
          - cell:
            - link "Tuesday 2 February"
            - list:
              - listitem:
                - link "Lecture, Tuesday 2 February, 09:00–10:00"
  `);
});

test.describe("on a phone, by keyboard", () => {
  test.use({ viewport: PHONE });

  test("12: every day is reached, with its date and count", async ({
    page,
    request,
  }) => {
    await has(request, ...FIVE);
    await start(page, "/calendar?month=2027-01");

    const expected = daysFrom("2026-12-28", 35).map(
      (date) =>
        `${date}, ${date === "Tuesday 5 January" ? "5 items" : "no items"}`,
    );
    expect(await tabbed(page, 35)).toEqual(expected);
  });
});

// --- 13: after logging out ----------------------------------------------------

// Notes, from now on, whether the title was ever on screen or read out.
const watchForTitle = (page: Page) =>
  page.context().addInitScript(() => {
    new MutationObserver(() => {
      const named = [...document.querySelectorAll("[aria-label], [title]")];
      const shown = [
        document.body?.textContent ?? "",
        ...named.map((one) => one.getAttribute("aria-label") ?? ""),
        ...named.map((one) => one.getAttribute("title") ?? ""),
      ].some((text) => text.includes("Secret"));
      if (shown) sessionStorage.setItem("title-was-shown", "yes");
    }).observe(document, { childList: true, subtree: true });
  });

const shownTitle = (target: Locator) =>
  target.page().evaluate(() => sessionStorage.getItem("title-was-shown"));

for (const [view, name] of [
  ["day=2027-01-06", "Day"],
  ["week=2027-01-04", "Week"],
  ["month=2027-01", "Month"],
] as const) {
  test(`13: after logging out from ${name}, Back shows no title`, async ({
    page,
    request,
  }) => {
    await has(request, at("Secret", "2027-01-06"));
    await start(page, `/calendar?${view}`);
    await expect(link(page, "Secret")).toBeVisible();
    // One on, so that Back leads to the view that had the title.
    await step(page, name, `Next ${name.toLowerCase()}`).click();
    await expect(link(page, "Secret")).toHaveCount(0);
    await button(page, "Log out").click();
    await expect(heading(page, "Log in")).toBeVisible();
    await watchForTitle(page);

    await page.goBack();

    await expect(heading(page, "Log in")).toBeVisible();
    await expect(page.getByText("Secret")).toHaveCount(0);
    expect(await shownTitle(page.locator("body"))).toBeNull();
    // Nor kept in the browser for a later page to find.
    expect(
      await page.evaluate(() => JSON.stringify([localStorage, sessionStorage])),
    ).not.toContain("Secret");
    expect((await stored(request)).items).toHaveLength(1);
  });
}
