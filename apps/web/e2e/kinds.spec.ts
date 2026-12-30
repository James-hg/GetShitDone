// CAL-09W acceptance cases 1 to 13, numbered as in the ticket.
import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test,
} from "@playwright/test";
import { randomUUID } from "node:crypto";
import { signIn } from "./sign-in";
import { received, resetStub, stored, stubHas } from "./stub-control";
import type { Item } from "./stub-api.mjs";
import { tabKey } from "./tab-key";

// Monday 4 January 2027, early in the morning.
const NOW = "2027-01-04T08:00:00-07:00";
const WEEK = "/calendar?week=2027-01-04";
const WIDE = { width: 1280, height: 800 };
const PHONE = { width: 375, height: 812 };
const ZONE = "America/Vancouver";

// The device is in Phoenix, whose clock reads as Vancouver's does here. Browsers
// with older zone data have Vancouver an hour behind in winter.
test.use({ timezoneId: "America/Phoenix", viewport: WIDE });

test.beforeEach(async ({ request }) => {
  await resetStub(request);
});

type Seed = {
  title: string;
  type?: Item["type"];
  // The first day and the day after the last, for an all-day item.
  days?: [string, string];
  // Clock readings. A reminder has no end.
  start?: string;
  end?: string;
  zone?: string;
};

function item(seed: Seed): Item {
  const { title, type = "EVENT", days, zone = ZONE } = seed;
  const start = days ? null : (seed.start ?? "2027-01-04T09:00");
  const end =
    days || type === "REMINDER" ? null : (seed.end ?? "2027-01-04T11:00");
  return {
    id: randomUUID(),
    type,
    title,
    allDay: Boolean(days),
    startDate: days?.[0] ?? null,
    endDate: days?.[1] ?? null,
    timezone: days ? null : zone,
    startLocal: start,
    endLocal: end,
    // The stub works out what it answers from the readings.
    startAt: null,
    endAt: null,
    categoryId: null,
    countsTowardWorkload: false,
    blocksAvailability: !days && type !== "REMINDER",
    description: null,
    location: null,
    version: 0,
  };
}

// Items as if saved earlier.
async function has(request: APIRequestContext, ...seeds: Seed[]) {
  const { items } = await stored(request);
  await stubHas(request, { items: [...items, ...seeds.map(item)] });
}

// Changes the only item from somewhere else, as another device would.
async function changedElsewhere(
  request: APIRequestContext,
  change: Partial<Item>,
) {
  const [one] = (await stored(request)).items;
  await stubHas(request, {
    items: [{ ...one!, ...change, version: one!.version + 1 }],
  });
}

const nowAllDay = (startDate: string, endDate: string): Partial<Item> => ({
  allDay: true,
  startDate,
  endDate,
  timezone: null,
  startLocal: null,
  endLocal: null,
});

const heading = (page: Page, name: string) =>
  page.getByRole("heading", { name, exact: true });
const navLink = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Main" }).getByRole("link", { name });
const list = (page: Page, name: string) =>
  page.getByRole("list", { name, exact: true });
const todays = (page: Page) => list(page, "Today's events");
// Every item is a link in one of the lists.
const cards = (page: Page) =>
  page.getByRole("main").getByRole("list").getByRole("link");
const card = (page: Page, title: string) =>
  cards(page).filter({ hasText: title });
const field = (page: Page, label: string) =>
  page.getByLabel(label, { exact: true });
const kind = (page: Page) => page.getByRole("combobox", { name: "Kind" });
const allDay = (page: Page) =>
  page.getByRole("checkbox", { name: "All day", exact: true });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const save = (page: Page) => button(page, "Save");
const addLink = (page: Page) =>
  page.getByRole("link", { name: "Add", exact: true });
const changedPanel = (page: Page, noun = "event") =>
  page.getByRole("group", {
    name: `This ${noun} has changed since you opened it.`,
  });

async function start(page: Page, address?: string) {
  await page.clock.setFixedTime(NOW);
  await signIn(page);
  if (address) await page.goto(address);
}

const bodies = async (page: Page, method: "POST" | "PATCH") =>
  (await received(page.request))
    .filter(
      (one) => one.method === method && one.path.startsWith("/api/v1/items"),
    )
    .map((one) => JSON.parse(one.body) as Record<string, unknown>);

async function expectFields(page: Page, expected: Record<string, string>) {
  for (const [label, value] of Object.entries(expected)) {
    await expect(field(page, label)).toHaveValue(value);
  }
}

const absent = async (page: Page, ...labels: string[]) => {
  for (const label of labels) {
    await expect(field(page, label)).toHaveCount(0);
  }
};

const fitsAcross = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth <=
      document.documentElement.clientWidth,
  );

// Opens the only item's page from Today.
async function open(page: Page, title: string) {
  await card(page, title).click();
  await expect(save(page)).toBeVisible();
}

// --- 1: each kind, and each all-day form ------------------------------------

type Added = {
  name: string;
  kind: string;
  fill: (page: Page) => Promise<void>;
  body: Record<string, unknown>;
  // What it is heard as in Today and on Monday in Week.
  heard: string;
  // What its second line says.
  line: string;
  allDay?: boolean;
};

const timed = { timezone: ZONE, startLocal: "2027-01-04T09:00" };
const ticked = (page: Page) => allDay(page).check();

const added: Added[] = [
  {
    name: "an event",
    kind: "Event",
    fill: async () => {},
    body: { type: "EVENT", ...timed, endLocal: "2027-01-04T10:00" },
    heard: "Java, Monday 4 January, 09:00–10:00",
    line: "09:00–10:00",
  },
  {
    name: "a Work Block",
    kind: "Work Block",
    fill: async () => {},
    body: { type: "WORK_BLOCK", ...timed, endLocal: "2027-01-04T10:00" },
    heard: "Java, Work Block, Monday 4 January, 09:00–10:00",
    line: "Work Block · 09:00–10:00",
  },
  {
    name: "a Free Block",
    kind: "Free Block",
    fill: async () => {},
    body: { type: "FREE_BLOCK", ...timed, endLocal: "2027-01-04T10:00" },
    heard: "Java, Free Block, Monday 4 January, 09:00–10:00",
    line: "Free Block · 09:00–10:00",
  },
  {
    name: "a reminder at a time",
    kind: "Reminder",
    fill: async () => {},
    body: { type: "REMINDER", ...timed },
    heard: "Java, Reminder, Monday 4 January, 09:00",
    line: "Reminder · 09:00",
  },
  {
    name: "an event of one whole day",
    kind: "Event",
    fill: ticked,
    body: {
      type: "EVENT",
      allDay: true,
      startDate: "2027-01-04",
      endDate: "2027-01-05",
    },
    heard: "Java, Monday 4 January, All day",
    line: "All day",
    allDay: true,
  },
  {
    name: "an event of several days",
    kind: "Event",
    fill: async (page) => {
      await ticked(page);
      await field(page, "Last day").fill("2027-01-06");
    },
    body: {
      type: "EVENT",
      allDay: true,
      startDate: "2027-01-04",
      endDate: "2027-01-07",
    },
    heard: "Java, Monday 4 January, All day, Mon 4 Jan to Wed 6 Jan",
    line: "All day, Mon 4 Jan to Wed 6 Jan",
    allDay: true,
  },
  {
    name: "a reminder for a day",
    kind: "Reminder",
    fill: ticked,
    body: {
      type: "REMINDER",
      allDay: true,
      startDate: "2027-01-04",
      endDate: "2027-01-05",
    },
    heard: "Java, Reminder, Monday 4 January, All day",
    line: "Reminder · All day",
    allDay: true,
  },
];

for (const one of added) {
  test(`1: ${one.name} is added, and shown in Today and Week`, async ({
    page,
  }) => {
    await start(page);
    await addLink(page).click();
    await expect(heading(page, "Add")).toBeVisible();
    await expect(kind(page)).toHaveValue("EVENT");
    await kind(page).selectOption({ label: one.kind });
    await field(page, "Title").fill("Java");
    await one.fill(page);
    await save(page).click();

    await expect(page).toHaveURL("/");
    // Exactly this: nothing for another kind is sent along.
    expect(await bodies(page, "POST")).toEqual([
      { title: "Java", categoryId: null, ...one.body },
    ]);
    const today = todays(page).getByRole("link");
    await expect(today).toHaveAccessibleName(one.heard);
    await expect(today.getByText(one.line, { exact: true })).toBeVisible();

    await navLink(page, "Calendar").click();
    const monday = list(
      page,
      one.allDay ? "All day, Monday 4 January" : "Monday 4 January",
    ).getByRole("link");
    await expect(monday).toHaveAccessibleName(one.heard);
    await expect(monday.getByText(one.line, { exact: true })).toBeVisible();
  });
}

test("1: the form says what each kind is, and shows only its fields", async ({
  page,
}) => {
  await start(page);
  await addLink(page).click();
  await expect(kind(page)).toHaveValue("EVENT");
  await expect(kind(page).locator("option")).toHaveText([
    "Event",
    "Work Block",
    "Free Block",
    "Reminder",
  ]);
  await expect(kind(page)).toHaveAccessibleDescription(
    "Something that happens at a set time, or all day.",
  );

  for (const [label, meaning] of [
    ["Work Block", "Time you set aside to work."],
    ["Free Block", "Time you keep free."],
  ] as const) {
    await kind(page).selectOption({ label });
    await expect(kind(page)).toHaveAccessibleDescription(meaning);
    await expect(allDay(page)).toHaveCount(0);
    await expect(field(page, "End time")).toBeVisible();
  }

  await kind(page).selectOption({ label: "Reminder" });
  await expect(kind(page)).toHaveAccessibleDescription(
    "Shows in your calendar. It does not notify you.",
  );
  await expectFields(page, { Date: "2027-01-04", Time: "09:00" });
  await absent(page, "Start date", "End date", "End time", "First day");

  await allDay(page).check();
  await expectFields(page, { Date: "2027-01-04" });
  await absent(page, "Time", "Time zone", "Last day");

  await kind(page).selectOption({ label: "Event" });
  await expectFields(page, {
    "First day": "2027-01-04",
    "Last day": "2027-01-04",
  });
  await absent(page, "Start date", "End time", "Time zone");
});

test("switching kind or All day brings back what was typed", async ({
  page,
}) => {
  await start(page);
  await addLink(page).click();
  await field(page, "Title").fill("Java");
  await field(page, "End time").fill("11:30");

  await kind(page).selectOption({ label: "Reminder" });
  await field(page, "Time").fill("13:00");
  await kind(page).selectOption({ label: "Free Block" });
  // The end kept its distance from the start.
  await expectFields(page, {
    Title: "Java",
    "Start time": "13:00",
    "End time": "15:30",
  });

  await kind(page).selectOption({ label: "Event" });
  await allDay(page).check();
  await field(page, "Last day").fill("2027-01-08");
  // Ticked, but a Work Block takes no notice, and shows the days as times.
  await kind(page).selectOption({ label: "Work Block" });
  await expectFields(page, {
    "Start date": "2027-01-04",
    "Start time": "13:00",
    "End date": "2027-01-08",
    "End time": "15:30",
  });
  await kind(page).selectOption({ label: "Event" });
  await expect(allDay(page)).toBeChecked();
  await expectFields(page, {
    "First day": "2027-01-04",
    "Last day": "2027-01-08",
  });

  // Moving the first day keeps the number of days.
  await field(page, "First day").fill("2027-01-11");
  await expectFields(page, { "Last day": "2027-01-15" });
});

// --- 2, 3: whole days --------------------------------------------------------

const fifthAndSixth: Seed = {
  title: "Retreat",
  days: ["2027-01-05", "2027-01-07"],
};

test("2: all day from 5 to 6 January is sent to the 7th, and opens as the 6th", async ({
  page,
}) => {
  await start(page);
  await addLink(page).click();
  await field(page, "Title").fill("Retreat");
  await allDay(page).check();
  await field(page, "First day").fill("2027-01-05");
  await field(page, "Last day").fill("2027-01-06");
  await save(page).click();

  await expect(page).toHaveURL("/");
  expect(await bodies(page, "POST")).toMatchObject([
    { startDate: "2027-01-05", endDate: "2027-01-07" },
  ]);
  await navLink(page, "Calendar").click();
  for (const day of ["Tuesday 5 January", "Wednesday 6 January"]) {
    await expect(list(page, `All day, ${day}`)).toHaveText(
      /Retreat.*All day, Tue 5 Jan to Wed 6 Jan/,
    );
  }
  await expect(cards(page)).toHaveCount(2);

  await card(page, "Retreat").first().click();
  await expect(allDay(page)).toBeChecked();
  await expectFields(page, {
    "First day": "2027-01-05",
    "Last day": "2027-01-06",
  });
  // Nothing was changed, so nothing is sent.
  await save(page).click();
  await expect(page).toHaveURL(WEEK);
  expect(await bodies(page, "PATCH")).toEqual([]);
});

for (const zone of ["Pacific/Kiritimati", "Etc/GMT+12"]) {
  test.describe(`on a device in ${zone}`, () => {
    test.use({ timezoneId: zone });

    test("3: the event is on the 5th and the 6th", async ({
      page,
      request,
    }) => {
      await has(request, fifthAndSixth);
      await start(page, WEEK);

      for (const day of ["Tuesday 5 January", "Wednesday 6 January"]) {
        await expect(
          list(page, `All day, ${day}`).getByRole("link"),
        ).toHaveAccessibleName(
          `Retreat, ${day}, All day, Tue 5 Jan to Wed 6 Jan`,
        );
      }
      await expect(cards(page)).toHaveCount(2);

      await card(page, "Retreat").first().click();
      await expectFields(page, {
        "First day": "2027-01-05",
        "Last day": "2027-01-06",
      });
    });
  });
}

// --- 4, 5: from times to all day ----------------------------------------------

test("4: All day chosen and taken back leaves the times, and nothing to send", async ({
  page,
  request,
}) => {
  await has(request, { title: "Java" });
  await start(page);
  await open(page, "Java");

  await allDay(page).check();
  await expectFields(page, {
    "First day": "2027-01-04",
    "Last day": "2027-01-04",
  });
  await absent(page, "Start time", "End time", "Time zone");
  await allDay(page).uncheck();
  await expectFields(page, {
    "Start date": "2027-01-04",
    "Start time": "09:00",
    "End date": "2027-01-04",
    "End time": "11:00",
    "Time zone": ZONE,
  });
  await save(page).click();

  await expect(page).toHaveURL("/");
  expect(await bodies(page, "PATCH")).toEqual([]);
});

for (const [end, last] of [
  ["2027-01-05T00:00", "2027-01-04"],
  ["2027-01-05T00:30", "2027-01-05"],
] as const) {
  test(`5: an event from 22:00 to ${end} ends all day on ${last}`, async ({
    page,
    request,
  }) => {
    await has(request, { title: "Java", start: "2027-01-04T22:00", end });
    await start(page);
    await open(page, "Java");

    await allDay(page).check();

    await expectFields(page, {
      "First day": "2027-01-04",
      "Last day": last,
    });
  });
}

test("an all-day item given times is offered the account's zone", async ({
  page,
  request,
}) => {
  await stubHas(request, { timezone: "America/Toronto" });
  await has(request, { title: "Java", days: ["2027-01-04", "2027-01-05"] });
  await start(page);
  await open(page, "Java");

  await allDay(page).uncheck();

  await expectFields(page, {
    "Start date": "2027-01-04",
    "Start time": "09:00",
    "End date": "2027-01-04",
    "End time": "10:00",
    "Time zone": "America/Toronto",
  });
  await save(page).click();
  await expect(page).toHaveURL("/");
  expect(await bodies(page, "PATCH")).toEqual([
    {
      timezone: "America/Toronto",
      startLocal: "2027-01-04T09:00",
      endLocal: "2027-01-04T10:00",
    },
  ]);
});

// --- 6, 7: another kind ------------------------------------------------------

test("6: an event becomes a Work Block, and that is undone", async ({
  page,
  request,
}) => {
  await has(request, { title: "Java" });
  await start(page);
  await open(page, "Java");

  await kind(page).selectOption({ label: "Work Block" });
  await save(page).click();

  await expect(page).toHaveURL("/");
  expect(await bodies(page, "PATCH")).toEqual([{ type: "WORK_BLOCK" }]);
  await expect(card(page, "Java")).toHaveAccessibleName(
    "Java, Work Block, Monday 4 January, 09:00–11:00",
  );

  await button(page, "Undo").click();

  await expect(card(page, "Java")).toHaveAccessibleName(
    "Java, Monday 4 January, 09:00–11:00",
  );
  expect((await stored(request)).items[0]!.type).toBe("EVENT");
});

test("7: an event becomes a reminder in one request, with no end", async ({
  page,
  request,
}) => {
  await has(request, { title: "Java" });
  await start(page);
  await open(page, "Java");

  await kind(page).selectOption({ label: "Reminder" });
  await save(page).click();

  await expect(page).toHaveURL("/");
  expect(await bodies(page, "PATCH")).toEqual([
    { type: "REMINDER", timezone: ZONE, startLocal: "2027-01-04T09:00" },
  ]);
  await expect(card(page, "Java")).toHaveAccessibleName(
    "Java, Reminder, Monday 4 January, 09:00",
  );
});

// --- 8: many all-day items ----------------------------------------------------

const TEN = Array.from({ length: 10 }, (_, at) => `Whole ${at + 1}`);
const crowded: Seed[] = [
  ...TEN.map((title): Seed => ({ title, days: ["2027-01-05", "2027-01-06"] })),
  ...["09:00", "13:00", "22:00"].map((from): Seed => ({
    title: `At ${from}`,
    start: `2027-01-05T${from}`,
    end: `2027-01-05T${from.slice(0, 2)}:45`,
  })),
];
const TUESDAY = "Tuesday 5 January";
const allDayList = (page: Page) => list(page, `All day, ${TUESDAY}`);

// The box that scrolls the hours.
const grid = (page: Page) =>
  list(page, TUESDAY).locator("xpath=ancestor::div[3]");
const scrolled = (box: Locator) => box.evaluate((el) => el.scrollTop);
const boxOf = async (target: Locator) => (await target.boundingBox())!;

// Wholly inside the other, give or take a pixel.
async function inside(target: Locator, outer: Locator) {
  const [a, b] = [await boxOf(target), await boxOf(outer)];
  return a.y >= b.y - 1 && a.y + a.height <= b.y + b.height + 1;
}

test("8: with ten all-day items, the wide grid keeps its hours usable", async ({
  page,
  request,
  browserName,
}) => {
  await has(request, ...crowded);
  await start(page, WEEK);
  const all = allDayList(page).getByRole("link");
  await expect(all).toHaveCount(10);
  await expect(list(page, TUESDAY).getByRole("link")).toHaveCount(3);

  // The row has a set height, and scrolls what does not fit.
  const row = await boxOf(allDayList(page));
  expect(row.height).toBeLessThanOrEqual(120);
  expect(
    await allDayList(page).evaluate((el) => el.scrollHeight > el.clientHeight),
  ).toBe(true);
  const outer = await boxOf(grid(page));
  // Most of the grid is still hours.
  expect(row.y + row.height - outer.y).toBeLessThan(outer.height / 2);
  // It opens at 08:00 all the same, so 09:00 is just under the row.
  const nine = await boxOf(card(page, "At 09:00"));
  const hour = 64;
  expect(Math.abs(nine.y - (row.y + row.height) - hour)).toBeLessThan(4);

  // It stays while the hours scroll.
  await grid(page).evaluate((el) => (el.scrollTop = el.scrollHeight));
  expect((await boxOf(allDayList(page))).y).toBeCloseTo(row.y, 0);
  await card(page, "At 22:00").click({ trial: true });

  // A keyboard reaches each one, which comes into view in its row without
  // moving the hours.
  await grid(page).evaluate((el) => (el.scrollTop = 300));
  await all.first().focus();
  for (const [at, title] of TEN.toSorted((a, b) =>
    a.toLowerCase().localeCompare(b.toLowerCase()),
  ).entries()) {
    if (at > 0) await page.keyboard.press(tabKey(browserName));
    const focused = page.locator(":focus");
    await expect(focused).toHaveAttribute(
      "aria-label",
      new RegExp(`^${title},`),
    );
    expect(await inside(focused, allDayList(page))).toBe(true);
    expect(await scrolled(grid(page))).toBe(300);
  }

  // And each can be clicked.
  for (let at = 0; at < 10; at++) await all.nth(at).click({ trial: true });
  await all.last().click();
  await expect(save(page)).toBeVisible();
});

test("8: with ten all-day items at 375 px, every item is there to reach", async ({
  page,
  request,
}) => {
  await page.setViewportSize(PHONE);
  await has(request, ...crowded);
  await start(page, WEEK);
  await expect(cards(page)).toHaveCount(13);

  for (let at = 0; at < 13; at++)
    await cards(page).nth(at).click({ trial: true });
  // All-day items come first, and none is cut off by the row.
  await expect(cards(page).first()).toHaveAccessibleName(/All day/);
  await expect(cards(page).nth(10)).toHaveAccessibleName(/09:00/);
  expect(
    await allDayList(page).evaluate((el) => el.scrollHeight - el.clientHeight),
  ).toBeLessThanOrEqual(0);
  expect(await fitsAcross(page)).toBe(true);
});

test("all-day items come first in Today, before what ran on from yesterday", async ({
  page,
  request,
}) => {
  await has(
    request,
    { title: "Night", start: "2027-01-03T23:00", end: "2027-01-04T01:00" },
    { title: "Holiday", days: ["2027-01-04", "2027-01-05"] },
  );
  await start(page);

  await expect(todays(page).getByRole("link")).toHaveText([/Holiday/, /Night/]);
});

// --- 9: a reminder from another zone -----------------------------------------

test.describe("on a device in Toronto", () => {
  test.use({ timezoneId: "America/Toronto" });

  test("9: a Vancouver reminder shows both times, at its own", async ({
    page,
    request,
  }) => {
    await has(request, {
      title: "Call",
      type: "REMINDER",
      start: "2027-01-05T09:00",
    });
    await page.clock.setFixedTime("2027-01-04T08:00:00-05:00");
    await signIn(page);
    await page.goto(WEEK);

    const call = list(page, TUESDAY).getByRole("link");
    await expect(call).toHaveAccessibleName(
      "Call, Reminder, Tuesday 5 January, 11:00 (09:00 America/Vancouver)",
    );
    await expect(
      call.getByText("Reminder · 11:00 (09:00 America/Vancouver)"),
    ).toBeVisible();
    // A short box, with its top at 11:00: two hours under the 09:00 label.
    const box = await boxOf(call);
    expect(box.height).toBeCloseTo(32, 0);
    const label = await boxOf(page.getByText("11:00", { exact: true }));
    expect(Math.abs(box.y - label.y)).toBeLessThan(label.height);
  });
});

// --- 10: changed elsewhere ----------------------------------------------------

test("10: a kind and dates changed elsewhere are shown in words", async ({
  page,
  request,
}) => {
  await has(request, { title: "Java" });
  await start(page);
  await open(page, "Java");
  await changedElsewhere(request, {
    type: "REMINDER",
    ...nowAllDay("2027-01-07", "2027-01-08"),
  });

  await field(page, "Title").fill("Java lab");
  await save(page).click();

  const also = changedPanel(page).getByRole("list", { name: "Also changed" });
  await expect(also.getByRole("listitem")).toHaveText([
    "Kind: Reminder",
    "When: All day, Thursday 7 January 2027",
  ]);
  await button(page, "Save my changes").click();

  await expect(page).toHaveURL("/");
  // Only what was edited goes on top of the saved version.
  expect((await bodies(page, "PATCH")).at(-1)).toEqual({ title: "Java lab" });
});

test("10: a kind changed here is listed beside the saved one", async ({
  page,
  request,
}) => {
  await has(request, { title: "Java" });
  await start(page);
  await open(page, "Java");
  await changedElsewhere(request, nowAllDay("2027-01-05", "2027-01-07"));

  await kind(page).selectOption({ label: "Work Block" });
  await save(page).click();

  const mine = changedPanel(page).getByRole("list", { name: "Your changes" });
  // A Work Block cannot hold whole days, so this one's times go with it.
  await expect(mine.getByRole("listitem")).toHaveText([
    /^KindYours: Work BlockSaved: Event$/,
    /^WhenYours: Monday 4 January 2027, 09:00 to 11:00 \(America\/Vancouver\)Saved: All day, Tuesday 5 January 2027 to Wednesday 6 January 2027$/,
  ]);
  await button(page, "Save my changes").click();

  await expect(page).toHaveURL("/");
  expect((await bodies(page, "PATCH")).at(-1)).toEqual({
    type: "WORK_BLOCK",
    timezone: ZONE,
    startLocal: "2027-01-04T09:00",
    endLocal: "2027-01-04T11:00",
  });
});

test("10: a kind changed here keeps the times saved elsewhere", async ({
  page,
  request,
}) => {
  await has(request, { title: "Java" });
  await start(page);
  await open(page, "Java");
  await changedElsewhere(request, {
    startLocal: "2027-01-04T15:00",
    endLocal: "2027-01-04T16:00",
  });

  await kind(page).selectOption({ label: "Reminder" });
  await save(page).click();
  await button(page, "Save my changes").click();

  await expect(page).toHaveURL("/");
  expect((await stored(request)).items[0]).toMatchObject({
    type: "REMINDER",
    startLocal: "2027-01-04T15:00",
    endLocal: null,
  });
});

test("10: deleting what changed elsewhere says how it is now", async ({
  page,
  request,
}) => {
  await has(request, { title: "Java", type: "REMINDER" });
  await start(page);
  await open(page, "Java");
  await changedElsewhere(request, nowAllDay("2027-01-04", "2027-01-05"));

  await button(page, "Delete").click();

  const now = changedPanel(page, "reminder").getByRole("list", {
    name: "The saved event",
  });
  await expect(now.getByRole("listitem")).toContainText([
    "Title: Java",
    "Kind: Reminder",
    "When: All day, Monday 4 January 2027",
  ]);
});

// --- 11: the server's messages -----------------------------------------------

async function expectBeside(input: Locator, message: string) {
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await expect(input).toHaveAccessibleDescription(new RegExp(message));
  await expect(input).toBeFocused();
}

test("11: a message about a day is beside it, with focus", async ({ page }) => {
  await start(page);
  await addLink(page).click();
  await field(page, "Title").fill("Java");
  await allDay(page).check();

  await field(page, "Last day").fill("2027-01-03");
  await save(page).click();
  await expectBeside(
    field(page, "Last day"),
    "Choose a last day that is not before the first",
  );

  // The messages of fields that are no longer shown go with them.
  await allDay(page).uncheck();
  await allDay(page).check();
  await expect(
    page.getByText("Choose a last day that is not before the first"),
  ).toHaveCount(0);

  await field(page, "First day").fill("1999-01-04");
  await field(page, "Last day").fill("2027-01-04");
  await save(page).click();
  await expectBeside(field(page, "First day"), "Use a year from 2000 to 2100");
});

test("11: an empty day is asked for before anything is sent", async ({
  page,
}) => {
  await start(page);
  await addLink(page).click();
  await field(page, "Title").fill("Java");
  await allDay(page).check();
  await field(page, "Last day").fill("");
  await save(page).click();
  await expectBeside(field(page, "Last day"), "Enter the last day");

  await kind(page).selectOption({ label: "Reminder" });
  await field(page, "Date").fill("");
  await save(page).click();
  await expectBeside(field(page, "Date"), "Enter a date");

  await allDay(page).uncheck();
  // The day that was emptied is still empty.
  await expect(field(page, "Date")).toHaveValue("");
  await field(page, "Date").fill("2027-01-04");
  await field(page, "Time").fill("");
  await save(page).click();
  await expectBeside(field(page, "Time"), "Enter a date and time");
  expect(await bodies(page, "POST")).toEqual([]);
});

test("11: a message about the kind is beside it, with focus", async ({
  page,
  request,
}) => {
  await has(request, { title: "Java" });
  await start(page);
  await open(page, "Java");
  // The stub cannot be brought to say this from the form, which sends the times
  // whenever the kind needs other ones.
  await page.route("**/api/v1/items/*", (route) =>
    route.request().method() === "PATCH"
      ? route.fulfill({
          status: 422,
          contentType: "application/problem+json",
          body: JSON.stringify({
            status: 422,
            code: "INVALID_FIELDS",
            title: "Some fields need attention",
            requestId: "req-1",
            fieldErrors: [
              {
                field: "type",
                code: "NOT_ALLOWED",
                message: "Its times do not fit this kind",
              },
            ],
          }),
        })
      : route.fallback(),
  );

  await kind(page).selectOption({ label: "Work Block" });
  await save(page).click();

  await expectBeside(kind(page), "Its times do not fit this kind");
  await expect(kind(page)).toHaveAccessibleDescription(
    "Time you set aside to work. Its times do not fit this kind",
  );
});

// --- 12: a keyboard, and a screen reader -------------------------------------

// Presses Tab until the element has focus.
async function tabTo(page: Page, browserName: string, target: Locator) {
  for (let presses = 0; presses < 40; presses++) {
    await page.keyboard.press(tabKey(browserName));
    if (await target.evaluate((el) => el === document.activeElement)) return;
  }
  throw new Error("Tab never reached the element");
}

for (const label of ["Work Block", "Free Block", "Reminder"]) {
  test(`12: a ${label} is added with a keyboard only`, async ({
    page,
    browserName,
  }) => {
    await start(page);
    await tabTo(page, browserName, addLink(page));
    await page.keyboard.press("Enter");
    await expect(save(page)).toBeVisible();

    await tabTo(page, browserName, kind(page));
    await page.keyboard.type(label);
    await expect(kind(page).locator("option:checked")).toHaveText(label);
    await tabTo(page, browserName, field(page, "Title"));
    await page.keyboard.type("Java");
    await tabTo(page, browserName, save(page));
    await page.keyboard.press("Enter");

    await expect(todays(page).getByRole("link")).toHaveAccessibleName(
      new RegExp(`^Java, ${label}, Monday 4 January, 09:00`),
    );
  });
}

// Adds one to the day of month, in the browser's own date field. The order of
// its parts depends on the machine, so each is tried until the day is what
// moves.
async function nextDay(page: Page, input: Locator) {
  const before = await input.inputValue();
  const next = before.slice(0, 8) + String(Number(before.slice(8)) + 1);
  const wanted = next.replace(/-(\d)$/, "-0$1");
  for (let part = 0; part < 3; part++) {
    await page.keyboard.press("ArrowUp");
    if ((await input.inputValue()) === wanted) return;
    await page.keyboard.press("ArrowDown");
    await expect(input).toHaveValue(before);
    await page.keyboard.press("ArrowRight");
  }
  throw new Error("No part of the date is the day");
}

test("12: all day from 5 to 6 January, with a keyboard only", async ({
  page,
  browserName,
}) => {
  await start(page, WEEK);
  await tabTo(page, browserName, addLink(page));
  await page.keyboard.press("Enter");
  await expect(save(page)).toBeVisible();

  await tabTo(page, browserName, field(page, "Title"));
  await page.keyboard.type("Retreat");
  await tabTo(page, browserName, allDay(page));
  await page.keyboard.press("Space");
  await expect(allDay(page)).toBeChecked();
  await tabTo(page, browserName, field(page, "First day"));
  await nextDay(page, field(page, "First day"));
  await expectFields(page, {
    "First day": "2027-01-05",
    "Last day": "2027-01-05",
  });
  await tabTo(page, browserName, field(page, "Last day"));
  await nextDay(page, field(page, "Last day"));
  await expectFields(page, { "Last day": "2027-01-06" });
  await tabTo(page, browserName, save(page));
  await page.keyboard.press("Enter");

  await expect(list(page, "All day, Tuesday 5 January")).toBeVisible();
  expect(await bodies(page, "POST")).toMatchObject([
    { startDate: "2027-01-05", endDate: "2027-01-07" },
  ]);
  await expect(page.getByRole("main")).toMatchAriaSnapshot(`
    - list "All day, Tuesday 5 January":
      - listitem:
        - link "Retreat, Tuesday 5 January, All day, Tue 5 Jan to Wed 6 Jan"
  `);
});

// --- 13: a plain event -------------------------------------------------------

test("13: a plain event is added and edited as before", async ({ page }) => {
  await start(page);
  await addLink(page).click();
  await field(page, "Title").fill("Java");
  await save(page).click();
  await expect(page).toHaveURL("/");
  expect(await bodies(page, "POST")).toStrictEqual([
    {
      type: "EVENT",
      title: "Java",
      timezone: ZONE,
      startLocal: "2027-01-04T09:00",
      endLocal: "2027-01-04T10:00",
      categoryId: null,
    },
  ]);

  await open(page, "Java");
  await expect(heading(page, "Edit event")).toBeVisible();
  await field(page, "Title").fill("Java lab");
  await save(page).click();
  await expect(page).toHaveURL("/");
  await open(page, "Java lab");
  await field(page, "End time").fill("12:00");
  await save(page).click();
  await expect(page).toHaveURL("/");

  expect(await bodies(page, "PATCH")).toStrictEqual([
    { title: "Java lab" },
    {
      timezone: ZONE,
      startLocal: "2027-01-04T09:00",
      endLocal: "2027-01-04T12:00",
    },
  ]);
});
