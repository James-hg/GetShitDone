// CAL-02W acceptance cases 1 to 14, numbered as in the ticket.
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from "@playwright/test";
import { randomUUID } from "node:crypto";
import { signIn } from "./sign-in";
import {
  endSessions,
  received,
  releaseHeld,
  resetStub,
  stored,
  stubHas,
  stubWill,
} from "./stub-control";
import { tabKey } from "./tab-key";

// Monday 4 January 2027, early in the morning in Toronto.
const NOW = "2027-01-04T08:00:00-05:00";
const WEEK = [
  "Monday 4 January",
  "Tuesday 5 January",
  "Wednesday 6 January",
  "Thursday 7 January",
  "Friday 8 January",
  "Saturday 9 January",
  "Sunday 10 January",
];
const WIDE = { width: 1280, height: 800 };
const PHONE = { width: 375, height: 812 };

test.use({ timezoneId: "America/Toronto", viewport: WIDE });

test.beforeEach(async ({ request }) => {
  await resetStub(request);
});

type Seed = {
  title: string;
  start: string;
  end: string;
  zone?: string;
  category?: string;
};

// Events as if saved earlier, or from another device.
async function has(request: APIRequestContext, ...events: Seed[]) {
  const { categories, items } = await stored(request);
  await stubHas(request, {
    items: [
      ...items,
      ...events.map(
        ({ title, start, end, zone = "America/Toronto", category }) => ({
          id: randomUUID(),
          type: "EVENT" as const,
          title,
          allDay: false,
          startDate: null,
          endDate: null,
          timezone: zone,
          blocksAvailability: true,
          description: null,
          location: null,
          version: 0,
          startLocal: start,
          endLocal: end,
          // The stub works out what it answers from the readings.
          startAt: "",
          endAt: "",
          categoryId:
            categories.find((one) => one.name === category)?.id ?? null,
          countsTowardWorkload: false,
        }),
      ),
    ],
  });
}

const monday = (title: string, from: string, to: string): Seed => ({
  title,
  start: `2027-01-04T${from}`,
  end: `2027-01-04T${to}`,
});

const lecture: Seed = {
  ...monday("Java lecture", "09:00", "11:00"),
  category: "School",
};
const LECTURE = "Java lecture, Monday 4 January, 09:00–11:00, School";

const heading = (page: Page, name: string) =>
  page.getByRole("heading", { name, exact: true });
const navLink = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Main" }).getByRole("link", { name });
const weekLink = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Week" }).getByRole("link", { name });
const weekName = (page: Page) => page.getByRole("heading", { level: 2 });
const dayHeadings = (page: Page) => page.getByRole("heading", { level: 3 });
const day = (page: Page, name: string) => page.getByRole("list", { name });
const todays = (page: Page) => day(page, "Today's events");
// Every event is a link in one of the day's lists.
const cards = (page: Page) =>
  page.getByRole("main").getByRole("list").getByRole("link");
const card = (page: Page, title: string) =>
  cards(page).filter({ hasText: title });
const alert = (page: Page) => page.getByRole("main").getByRole("alert");
const retry = (page: Page) => page.getByRole("button", { name: "Try again" });

const namesIn = (page: Page, list: string) =>
  day(page, list)
    .getByRole("link")
    .evaluateAll((all) => all.map((one) => one.getAttribute("aria-label")));

// Follows the main navigation, and waits until the page has taken over.
async function follow(page: Page, name: "Today" | "Calendar") {
  await navLink(page, name).click();
  await expect(heading(page, name)).toBeVisible();
}

// A new load, so that the clock and the address are both read afresh.
async function start(page: Page, now = NOW) {
  await page.clock.setFixedTime(now);
  await signIn(page);
}

async function openWeek(page: Page, week?: string) {
  await start(page);
  if (week) await page.goto(`/calendar?week=${week}`);
  else await follow(page, "Calendar");
  await expect(dayHeadings(page)).toHaveCount(7);
}

const reads = async (page: Page) =>
  (await received(page.request)).filter((one) =>
    one.path.startsWith("/api/v1/occurrences"),
  );

async function box(page: Page, title: string) {
  const found = await card(page, title).boundingBox();
  return found!;
}

// Where in the day's column a card starts and ends, in hours.
async function hoursOf(page: Page, list: string, title: string) {
  const column = (await day(page, list).boundingBox())!;
  const drawn = (await day(page, list)
    .getByRole("link", { name: title })
    .boundingBox())!;
  const hour = column.height / 24;
  return {
    from: (drawn.y - column.y) / hour,
    to: (drawn.y + drawn.height - column.y) / hour,
  };
}

// The hour at the top of the grid, under the day names.
const openedAt = (page: Page) =>
  day(page, "Monday 4 January").evaluate((list) => {
    let scroller = list.parentElement!;
    while (getComputedStyle(scroller).overflowY !== "auto") {
      scroller = scroller.parentElement!;
    }
    return scroller.scrollTop / (list.getBoundingClientRect().height / 24);
  });

// Whether nothing covers the middle or the corners of a card.
const uncovered = (page: Page, title: string) =>
  card(page, title).evaluate((element) => {
    const { left, right, top, bottom } = element.getBoundingClientRect();
    return [
      [(left + right) / 2, (top + bottom) / 2],
      [left + 3, top + 3],
      [right - 3, top + 3],
      [left + 3, bottom - 3],
      [right - 3, bottom - 3],
    ].every(([x, y]) => element.contains(document.elementFromPoint(x!, y!)));
  });

const fitsAcross = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth <=
      document.documentElement.clientWidth,
  );

test("1: today's lecture appears once on each page", async ({
  page,
  request,
}) => {
  await has(request, lecture);
  await start(page);

  await expect(page.getByText("Monday 4 January 2027")).toBeVisible();
  for (const list of ["Today's events", "Monday 4 January"]) {
    if (list === "Monday 4 January") await follow(page, "Calendar");
    await expect(day(page, list).getByRole("link")).toHaveCount(1);
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page)).toHaveAttribute("aria-label", LECTURE);
    for (const words of ["Java lecture", "09:00–11:00", "School"]) {
      await expect(cards(page).getByText(words)).toBeVisible();
    }
    // The category's color, with words that can be read on it.
    await expect(cards(page)).toHaveCSS("background-color", "rgb(37, 99, 235)");
    await expect(cards(page)).toHaveCSS("color", "rgb(255, 255, 255)");
  }
});

async function addEvent(page: Page, title: string, date: string) {
  await page.getByRole("link", { name: "Add", exact: true }).click();
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Start date").fill(date);
  await page.getByLabel("Start time").fill("10:00");
  await page.getByLabel("End time").fill("11:00");
  await page.getByRole("button", { name: "Save", exact: true }).click();
}

// Still there only if the page was never loaded again.
const mark = (page: Page) =>
  page.evaluate(() => Object.assign(window, { notReloaded: true }));
const marked = (page: Page) => page.evaluate(() => "notReloaded" in window);

test("2: an event added from Today or Calendar is there on return", async ({
  page,
}) => {
  await start(page);
  await expect(page.getByText("No events today.")).toBeVisible();
  await follow(page, "Calendar");
  await expect(page.getByText("No events this week.")).toBeVisible();
  await follow(page, "Today");
  await mark(page);

  await addEvent(page, "Java lecture", "2027-01-04");

  await expect(heading(page, "Today")).toBeVisible();
  await expect(todays(page).getByRole("link")).toHaveText(
    /Java lecture.*10:00–11:00/,
  );
  await follow(page, "Calendar");
  await expect(card(page, "Java lecture")).toBeVisible();

  // From Calendar, it opens on the week of what was added.
  await addEvent(page, "Lab", "2027-02-10");

  await expect(page).toHaveURL("/calendar?week=2027-02-08");
  await expect(weekName(page)).toHaveText("8 to 14 February 2027");
  await expect(day(page, "Wednesday 10 February").getByRole("link")).toHaveText(
    /Lab/,
  );
  expect(await marked(page)).toBe(true);
});

test("2: one saved elsewhere is there on coming back to the page", async ({
  page,
  request,
}) => {
  await start(page);
  await expect(page.getByText("No events today.")).toBeVisible();
  await mark(page);
  await navLink(page, "Settings").click();
  await expect(heading(page, "Settings")).toBeVisible();
  await has(request, lecture);

  await navLink(page, "Today").click();

  await expect(card(page, "Java lecture")).toBeVisible();
  expect(await marked(page)).toBe(true);
});

// The ticket's own example: from 1 November 2026, British Columbia stays seven
// hours behind UTC, so Toronto is two hours ahead of it in winter.
const call: Seed = {
  title: "Vancouver call",
  start: "2027-01-05T09:00",
  end: "2027-01-05T10:00",
  zone: "America/Vancouver",
};

test("3: a Vancouver event shows both times, at 11:00 in the grid", async ({
  page,
  request,
}) => {
  await has(request, call);
  await openWeek(page);

  await expect(cards(page)).toHaveAttribute(
    "aria-label",
    "Vancouver call, Tuesday 5 January, 11:00–12:00 (09:00–10:00 America/Vancouver)",
  );
  await expect(
    cards(page).getByText("11:00–12:00 (09:00–10:00 America/Vancouver)"),
  ).toBeAttached();
  const { from, to } = await hoursOf(
    page,
    "Tuesday 5 January",
    "Vancouver call",
  );
  expect(from).toBeCloseTo(11, 1);
  expect(to).toBeCloseTo(12, 1);
  // Level with the hour's label.
  const label = (await page.getByText("11:00", { exact: true }).boundingBox())!;
  const drawn = await box(page, "Vancouver call");
  expect(Math.abs(drawn.y - label.y)).toBeLessThan(label.height);
});

test.describe("on a device 12 hours behind UTC", () => {
  test.use({ timezoneId: "Etc/GMT+12" });

  // A "+" left as it is in an address means a space.
  test("3: the zone reaches the server percent-encoded", async ({
    page,
    request,
  }) => {
    await has(request, lecture);
    await openWeek(page, "2027-01-04");

    await expect(card(page, "Java lecture")).toHaveAttribute(
      "aria-label",
      /02:00–04:00 \(09:00–11:00 America\/Toronto\)/,
    );
    const [first] = await reads(page);
    expect(first!.path).toContain("zone=Etc%2FGMT%2B12");
  });
});

const overnight: Seed = {
  title: "Night shift",
  start: "2027-01-05T23:00",
  end: "2027-01-06T01:00",
};

test("4: an event past midnight is on both days", async ({ page, request }) => {
  await has(request, overnight);
  await openWeek(page);

  const words = "Tue 5 Jan 23:00 to Wed 6 Jan 01:00";
  await expect(cards(page)).toHaveCount(2);
  for (const [list, from, to] of [
    ["Tuesday 5 January", 23, 24],
    ["Wednesday 6 January", 0, 1],
  ] as const) {
    const one = day(page, list).getByRole("link");
    await expect(one).toHaveAttribute(
      "aria-label",
      `Night shift, ${list}, ${words}`,
    );
    await expect(one.getByText(words)).toBeAttached();
    const drawn = await hoursOf(page, list, "Night shift");
    expect(drawn.from).toBeCloseTo(from, 1);
    expect(drawn.to).toBeCloseTo(to, 1);
  }
});

const earlyRun = monday("Early run", "06:00", "07:00");
// Starts early on the Sunday before the week, and runs on into its Monday.
const fromLastWeek: Seed = {
  title: "Long haul",
  start: "2027-01-03T05:00",
  end: "2027-01-04T01:00",
};
const nineOClock = monday("Stand-up", "09:00", "09:30");

// Only an event that starts on a day shown can open the grid before 08:00.
for (const [what, events, shown, hour] of [
  ["nothing", [], 0, 8],
  ["a 09:00 event", [nineOClock], 1, 8],
  ["a night shift's tail and a 09:00 event", [overnight, nineOClock], 3, 8],
  ["a tail from the week before", [fromLastWeek, nineOClock], 2, 8],
  ["a 06:00 start, despite a tail", [overnight, earlyRun], 3, 6],
] as const) {
  test(`the grid opens at ${hour}:00 with ${what}`, async ({
    page,
    request,
  }) => {
    await has(request, ...events);
    await openWeek(page);
    await expect(cards(page)).toHaveCount(shown);

    await expect.poll(() => openedAt(page)).toBeCloseTo(hour, 1);
  });
}

const three: Seed[] = [
  monday("Alpha", "09:00", "11:00"),
  monday("Bravo", "10:00", "12:00"),
  monday("Charlie", "14:00", "15:00"),
];

test("5: of three events, the two that overlap stand side by side", async ({
  page,
  request,
  browserName,
}) => {
  await has(request, ...three);
  await openWeek(page);

  await expect(cards(page)).toHaveCount(3);
  const [a, b, c] = [
    await box(page, "Alpha"),
    await box(page, "Bravo"),
    await box(page, "Charlie"),
  ];
  expect(a.x + a.width).toBeLessThanOrEqual(b.x);
  expect(c.width).toBeGreaterThan(a.width * 1.8);
  // From here the keyboard is in use: a mouse's focus changes no box.
  await page.keyboard.press(tabKey(browserName));
  for (const title of ["Alpha", "Bravo", "Charlie"]) {
    await card(page, title).blur();
    expect(await uncovered(page, title)).toBe(true);
    await card(page, title).focus();
    await expect(card(page, title)).toBeFocused();
    // With focus, it has the day's full width. Without, it goes back.
    expect((await box(page, title)).width).toBeCloseTo(c.width, 0);
    await card(page, title).blur();
  }
});

test("a click on a box inside a longer one opens the one clicked", async ({
  page,
  request,
}) => {
  await has(
    request,
    monday("Long", "09:00", "12:00"),
    monday("Inside", "10:00", "11:00"),
  );
  await openWeek(page);
  const { items } = await stored(request);
  const inside = await box(page, "Inside");

  await page.mouse.click(
    inside.x + inside.width / 2,
    inside.y + inside.height / 2,
  );

  const clicked = items.find((one) => one.title === "Inside")!;
  await expect(page).toHaveURL(
    `/events/${clicked.id}?from=calendar&week=2027-01-04`,
  );
});

test("a very short event is tall enough to read and select", async ({
  page,
  request,
}) => {
  await has(
    request,
    monday("Blink", "09:00", "09:05"),
    monday("Wink", "09:10", "09:15"),
  );
  await openWeek(page);

  for (const title of ["Blink", "Wink"]) {
    expect((await box(page, title)).height).toBeGreaterThanOrEqual(30);
    await expect(card(page, title).getByText(title)).toBeInViewport({
      ratio: 1,
    });
    expect(await uncovered(page, title)).toBe(true);
    await card(page, title).focus();
    await expect(card(page, title)).toBeFocused();
    await card(page, title).blur();
  }
});

test("a tall event keeps its words in view while scrolled past its top", async ({
  page,
  request,
}) => {
  await has(request, {
    title: "Conference",
    start: "2027-01-05T09:00",
    end: "2027-01-07T17:00",
  });
  await openWeek(page);
  await expect(cards(page)).toHaveCount(3);
  await expect.poll(() => openedAt(page)).toBeCloseTo(8, 1);
  const middle = day(page, "Wednesday 6 January");

  await middle.evaluate((list) => {
    let scroller = list.parentElement!;
    while (getComputedStyle(scroller).overflowY !== "auto") {
      scroller = scroller.parentElement!;
    }
    scroller.scrollTop = list.getBoundingClientRect().height / 2;
  });

  await expect(middle.getByText("Conference")).toBeInViewport({ ratio: 1 });
});

const threeWeeks: Seed[] = [
  {
    title: "Earlier one",
    start: "2026-12-30T09:00",
    end: "2026-12-30T10:00",
  },
  { title: "This one", start: "2027-01-06T09:00", end: "2027-01-06T10:00" },
  { title: "Next one", start: "2027-01-13T09:00", end: "2027-01-13T10:00" },
];

async function expectWeek(
  page: Page,
  address: string,
  name: string,
  first: string,
  title: string,
) {
  await expect(page).toHaveURL(address);
  await expect(weekName(page)).toHaveText(name);
  await expect(dayHeadings(page).first()).toHaveText(first);
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page)).toContainText(title);
}

test("6: previous, next, this week, reload and Back agree", async ({
  page,
  request,
}) => {
  await has(request, ...threeWeeks);
  await openWeek(page);
  const now = () =>
    expectWeek(
      page,
      "/calendar",
      "4 to 10 January 2027",
      "Mon 4 Jan",
      "This one",
    );
  const next = () =>
    expectWeek(
      page,
      "/calendar?week=2027-01-11",
      "11 to 17 January 2027",
      "Mon 11 Jan",
      "Next one",
    );
  const earlier = () =>
    expectWeek(
      page,
      "/calendar?week=2026-12-28",
      "28 December 2026 to 3 January 2027",
      "Mon 28 Dec",
      "Earlier one",
    );
  await now();

  await weekLink(page, "Next week").click();
  await next();
  await weekLink(page, "Previous week").click();
  await expectWeek(
    page,
    "/calendar?week=2027-01-04",
    "4 to 10 January 2027",
    "Mon 4 Jan",
    "This one",
  );
  await weekLink(page, "Previous week").click();
  await earlier();
  await page.reload();
  await earlier();
  await weekLink(page, "This week").click();
  await now();
  await page.goBack();
  await earlier();
  await page.goForward();
  await now();
});

test("6: an address is moved to its week, without trapping Back", async ({
  page,
  request,
}) => {
  await has(request, ...threeWeeks);
  await start(page);

  // A Thursday.
  await page.goto("/calendar?week=2027-01-14");
  await expectWeek(
    page,
    "/calendar?week=2027-01-11",
    "11 to 17 January 2027",
    "Mon 11 Jan",
    "Next one",
  );
  await page.goto("/calendar?week=someday");
  await expectWeek(
    page,
    "/calendar",
    "4 to 10 January 2027",
    "Mon 4 Jan",
    "This one",
  );
  await page.goBack();

  await expect(page).toHaveURL("/calendar?week=2027-01-11");
});

test("7: a week across a year boundary has seven right dates", async ({
  page,
  request,
}) => {
  await has(
    request,
    {
      title: "Old year",
      start: "2026-12-31T23:00",
      end: "2026-12-31T23:30",
    },
    { title: "New year", start: "2027-01-01T00:00", end: "2027-01-01T01:00" },
  );
  await openWeek(page, "2026-12-28");

  await expect(dayHeadings(page)).toHaveText([
    "Mon 28 Dec",
    "Tue 29 Dec",
    "Wed 30 Dec",
    "Thu 31 Dec",
    "Fri 1 Jan",
    "Sat 2 Jan",
    "Sun 3 Jan",
  ]);
  await expect(
    day(page, "Thursday 31 December").getByRole("link"),
  ).toContainText("Old year");
  await expect(day(page, "Friday 1 January").getByRole("link")).toContainText(
    "New year",
  );
  await expect(cards(page)).toHaveCount(2);
});

// Toronto's clocks skip 02:00 to 03:00 on 14 March 2027, and repeat 01:00 to
// 02:00 on 7 November 2027.
for (const [change, monday_, headings, sunday, at] of [
  [
    "spring",
    "2027-03-08",
    [8, 9, 10, 11, 12, 13, 14].map((date) => `${date} Mar`),
    "2027-03-14",
    "Sunday 14 March",
  ],
  [
    "autumn",
    "2027-11-01",
    [1, 2, 3, 4, 5, 6, 7].map((date) => `${date} Nov`),
    "2027-11-07",
    "Sunday 7 November",
  ],
] as const) {
  test(`7: a week when clocks change in ${change} has seven right dates`, async ({
    page,
    request,
  }) => {
    await has(
      request,
      { title: "Before", start: `${sunday}T00:30`, end: `${sunday}T03:30` },
      { title: "Late", start: `${sunday}T23:00`, end: `${sunday}T23:30` },
    );
    await openWeek(page, monday_);

    const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    await expect(dayHeadings(page)).toHaveText(
      headings.map((date, index) => `${names[index]} ${date}`),
    );
    await expect(day(page, at).getByRole("link")).toHaveCount(2);
    await expect(cards(page)).toHaveCount(2);
    const drawn = await hoursOf(page, at, "Before");
    expect(drawn.from).toBeCloseTo(0.5, 1);
    expect(drawn.to).toBeCloseTo(3.5, 1);
  });
}

const busy: Seed[] = [
  ...three,
  lecture,
  overnight,
  call,
  {
    title: "Pneumonoultramicroscopicsilicovolcanoconiosis-discussion-group",
    start: "2027-01-08T09:00",
    end: "2027-01-08T10:00",
  },
];

// Where each day's name is.
const dayPlaces = (page: Page) =>
  dayHeadings(page).evaluateAll((all) =>
    all.map((one) => {
      const { x, y } = one.getBoundingClientRect();
      return { x, y };
    }),
  );

test("a wide window shows seven days side by side against the hours", async ({
  page,
  request,
}) => {
  await has(request, ...busy);
  await openWeek(page);

  const places = await dayPlaces(page);
  expect(new Set(places.map(({ y }) => y)).size).toBe(1);
  expect(new Set(places.map(({ x }) => x)).size).toBe(7);
  await expect(page.getByText("08:00", { exact: true })).toBeVisible();
  expect(await fitsAcross(page)).toBe(true);
});

test.describe("375 px wide", () => {
  test.use({ viewport: PHONE });

  test("8: Calendar lists by day, without sideways scrolling", async ({
    page,
    request,
  }) => {
    await has(request, ...busy);
    await openWeek(page);

    await expect(cards(page)).toHaveCount(8);
    const places = await dayPlaces(page);
    expect(new Set(places.map(({ x }) => x)).size).toBe(1);
    expect(places.map(({ y }) => y)).toEqual(
      places.map(({ y }) => y).toSorted((a, b) => a - b),
    );
    await expect(page.getByText("08:00", { exact: true })).toBeHidden();
    await expect(
      day(page, "Sunday 10 January").getByText("No events"),
    ).toBeVisible();
    // One under another, each as wide as the list.
    const [a, b] = [await box(page, "Alpha"), await box(page, "Bravo")];
    expect(b.y).toBeGreaterThanOrEqual(a.y + a.height);
    expect(b.width).toBe(a.width);
    expect(await fitsAcross(page)).toBe(true);

    await navLink(page, "Today").click();
    await expect(cards(page)).not.toHaveCount(0);
    expect(await fitsAcross(page)).toBe(true);
  });
});

test("9: with no events, both pages say so", async ({ page }) => {
  await start(page);
  await expect(page.getByText("No events today.")).toBeVisible();

  await navLink(page, "Calendar").click();

  await expect(page.getByText("No events this week.")).toBeVisible();
  await expect(dayHeadings(page)).toHaveCount(7);
  await expect(cards(page)).toHaveCount(0);
});

for (const name of ["Today", "Calendar"] as const) {
  for (const failure of ["fails", "tooMany"] as const) {
    test(`10: ${name} offers to try again when the read ${failure}`, async ({
      page,
      request,
    }) => {
      await has(request, lecture);
      await stubWill(request, { occurrences: failure });
      await start(page);
      await follow(page, name);

      // Calendar says which failure it was, and what would help.
      await expect(alert(page)).toContainText(
        name === "Calendar" && failure === "tooMany"
          ? "There are too many items to show a whole week. Try Day."
          : "Something went wrong.",
      );
      await expect(page.getByText(/No events (today|this week)/)).toHaveCount(
        0,
      );
      await stubWill(request, { occurrences: "ok" });
      await retry(page).click();

      await expect(card(page, "Java lecture")).toBeVisible();
      await expect(alert(page)).toHaveCount(0);
      await expect(heading(page, name)).toBeFocused();
    });
  }
}

test("11: Today moves to the new date at midnight", async ({
  page,
  request,
}) => {
  await has(request, lecture, {
    title: "Lab",
    start: "2027-01-05T13:00",
    end: "2027-01-05T14:00",
  });
  await page.clock.install({ time: new Date("2027-01-04T23:58:00-05:00") });
  await signIn(page);
  await expect(card(page, "Java lecture")).toBeVisible();

  await page.clock.fastForward("03:00");

  await expect(card(page, "Lab")).toBeVisible();
  await expect(cards(page)).toHaveCount(1);
  await expect(page.getByText("Tuesday 5 January 2027")).toBeVisible();
});

test("11: Calendar moves to the new week at Sunday midnight", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2027-01-10T23:58:00-05:00") });
  await signIn(page);
  await navLink(page, "Calendar").click();
  await expect(weekName(page)).toHaveText("4 to 10 January 2027");

  await page.clock.fastForward("03:00");

  await expect(weekName(page)).toHaveText("11 to 17 January 2027");
  await expect(heading(page, "Mon 11 Jan")).toHaveAttribute(
    "aria-current",
    "date",
  );
});

// A browser under test never loses the window's focus, so the events that say
// it came back are raised by hand.
const comeBack = (page: Page, event: "focus" | "visibilitychange") =>
  page.evaluate((type) => {
    window.dispatchEvent(new Event(type));
  }, event);

for (const [name, event] of [
  ["Today", "focus"],
  ["Today", "visibilitychange"],
  ["Calendar", "focus"],
] as const) {
  test(`12: ${name} shows what was added elsewhere on ${event}`, async ({
    page,
    request,
  }) => {
    await has(request, lecture);
    await start(page);
    await follow(page, name);
    await expect(card(page, "Java lecture")).toBeVisible();
    await has(request, monday("From the phone", "12:00", "13:00"));
    await stubWill(request, { occurrences: "hold" });
    const before = (await reads(page)).length;

    await comeBack(page, event);

    // The last known events stay while it reads.
    await expect.poll(async () => (await reads(page)).length).toBe(before + 1);
    await expect(card(page, "Java lecture")).toBeVisible();
    await expect(page.getByText("Loading…")).toHaveCount(0);
    await releaseHeld(request);
    await expect(card(page, "From the phone")).toBeVisible();
    await expect(cards(page)).toHaveCount(2);
  });
}

// Notes, in every page loaded from now on, whether the title was ever on
// screen, however briefly, including in a label.
const watchForTitle = (page: Page) =>
  page.context().addInitScript(() => {
    new MutationObserver(() => {
      if (document.body?.innerHTML.includes("Java")) {
        sessionStorage.setItem("title-was-shown", "yes");
      }
    }).observe(document, {
      attributes: true,
      childList: true,
      subtree: true,
    });
  });

for (const name of ["Today", "Calendar"] as const) {
  test(`13: after logging out from ${name}, Back shows no title`, async ({
    page,
    request,
  }) => {
    await has(request, lecture);
    await start(page);
    // Leaves a page of the planner for Back to return to.
    await follow(page, name === "Today" ? "Calendar" : "Today");
    await follow(page, name);
    await expect(card(page, "Java lecture")).toBeVisible();
    await page.getByRole("button", { name: "Log out" }).click();
    await expect(heading(page, "Log in")).toBeVisible();
    await watchForTitle(page);

    await page.goBack();

    await expect(page).toHaveURL(/\/login/);
    await expect(heading(page, "Log in")).toBeVisible();
    expect(
      await page.evaluate(async () => [
        sessionStorage.getItem("title-was-shown"),
        document.body.innerHTML.includes("Java"),
        JSON.stringify({ ...localStorage }).includes("Java"),
        JSON.stringify({ ...sessionStorage }).includes("Java"),
        (await indexedDB.databases()).length,
        (await caches.keys()).length,
      ]),
    ).toEqual([null, false, false, false, 0, 0]);
  });
}

// Playwright turns off the back/forward cache, so its events are raised by hand.
test("13: a page brought back after the session ended shows no title", async ({
  page,
  request,
}) => {
  await has(request, lecture);
  await openWeek(page);
  await expect(card(page, "Java lecture")).toBeVisible();
  await endSessions(request);
  await stubWill(request, { me: "hold" });

  for (const type of ["pagehide", "pageshow"]) {
    await page.evaluate((name) => {
      window.dispatchEvent(new PageTransitionEvent(name, { persisted: true }));
    }, type);
    expect(await page.content()).not.toContain("Java lecture");
  }

  await releaseHeld(request);
  await expect(page).toHaveURL(/\/login/);
});

const spread: Seed[] = [
  monday("Alpha", "09:00", "11:00"),
  monday("Bravo", "10:00", "12:00"),
  { ...overnight, category: "Work" },
  { title: "Sunday late", start: "2027-01-10T21:00", end: "2027-01-10T22:00" },
  { title: "Sunday early", start: "2027-01-10T01:00", end: "2027-01-10T02:00" },
];

const SHIFT = "Tue 5 Jan 23:00 to Wed 6 Jan 01:00, Work";
// What each day's list holds, in time order.
const spoken: string[][] = [
  [
    "Alpha, Monday 4 January, 09:00–11:00",
    "Bravo, Monday 4 January, 10:00–12:00",
  ],
  [`Night shift, Tuesday 5 January, ${SHIFT}`],
  [`Night shift, Wednesday 6 January, ${SHIFT}`],
  [],
  [],
  [],
  [
    "Sunday early, Sunday 10 January, 01:00–02:00",
    "Sunday late, Sunday 10 January, 21:00–22:00",
  ],
];

for (const [layout, viewport] of [
  ["wide", WIDE],
  ["narrow", PHONE],
] as const) {
  test.describe(`in the ${layout} layout`, () => {
    test.use({ viewport });

    test("14: a screen reader has each day as a list in time order", async ({
      page,
      request,
    }) => {
      await has(request, ...spread);
      await openWeek(page);
      await expect(cards(page)).toHaveCount(6);

      for (const [index, name] of WEEK.entries()) {
        await expect(day(page, name)).toBeVisible();
        expect(await namesIn(page, name)).toEqual(spoken[index]);
      }
      // The hour labels say nothing the events do not.
      expect(await page.getByRole("main").ariaSnapshot()).not.toContain(
        "08:00",
      );
    });

    test("14: a keyboard reaches every event, in order and in view", async ({
      page,
      request,
      browserName,
    }) => {
      await has(request, ...spread);
      await openWeek(page);
      await expect(cards(page)).toHaveCount(6);
      await weekLink(page, "Next week").focus();

      for (const name of spoken.flat()) {
        await page.keyboard.press(tabKey(browserName));
        // Past anything that can be focused only to be scrolled.
        const onCard = () =>
          page.evaluate(() => document.activeElement?.matches("li a") ?? false);
        if (!(await onCard())) await page.keyboard.press(tabKey(browserName));

        const focused = page.locator(":focus");
        await expect(focused).toHaveAttribute("aria-label", name);
        await expect(focused).toHaveCSS("outline-style", "solid");
        // All of its left edge is on screen, under nothing.
        expect(
          await focused.evaluate((element) => {
            const { left, top, bottom } = element.getBoundingClientRect();
            return [top + 4, bottom - 4].every((y) =>
              element.contains(document.elementFromPoint(left + 4, y)),
            );
          }),
        ).toBe(true);
      }
    });
  });
}
