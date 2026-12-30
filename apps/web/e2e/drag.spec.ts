// CAL-10W acceptance cases 1 to 13, numbered as in the ticket. Case 14 is that
// they all run in both browsers.
import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test,
} from "@playwright/test";
import { has as seeded, type Seed } from "./seed";
import { signIn } from "./sign-in";
import {
  received,
  releaseHeld,
  resetStub,
  stored,
  stubHas,
  stubWill,
} from "./stub-control";

// The device is in Phoenix, on UTC-7 in every version of the time zone data.
// WebKit on Linux has older data, where Vancouver is UTC-8 in January.
const ZONE = "America/Phoenix";
// Monday 4 January 2027, early in the morning.
const NOW = "2027-01-04T08:00:00-07:00";
const MONDAY = "Monday 4 January";
const DAY = "/calendar?day=2027-01-04";
const WEEK = "/calendar?week=2027-01-04";
// The height of an hour in the grid, in pixels.
const HOUR = 64;

test.use({ timezoneId: ZONE, viewport: { width: 1280, height: 800 } });

test.beforeEach(async ({ request }) => {
  await resetStub(request);
});

// Items are in the device's zone unless they say otherwise.
const has = (request: APIRequestContext, ...seeds: Seed[]) =>
  seeded(request, ...seeds.map((seed) => ({ zone: ZONE, ...seed })));

const event = (
  title: string,
  from: string,
  to: string,
  date = "2027-01-04",
): Seed => ({ title, start: `${date}T${from}`, end: `${date}T${to}` });
const lecture = event("Java lecture", "09:00", "11:00");

const list = (page: Page, day: string) =>
  page.getByRole("list", { name: day, exact: true });
const link = (page: Page | Locator, title: string) =>
  page.getByRole("link", { name: new RegExp(`^${title},`) });
const alert = (page: Page) => page.getByRole("main").getByRole("alert");
const undoButton = (page: Page) =>
  page.getByRole("button", { name: "Undo", exact: true });
const nav = (page: Page, name: string) =>
  page.getByRole("link", { name, exact: true });

async function start(page: Page, address: string) {
  await page.clock.setFixedTime(NOW);
  await signIn(page);
  await page.goto(address);
  await expect(page.getByRole("heading", { level: 2 })).toBeVisible();
  await expect(page.getByText("Loading…")).toHaveCount(0);
}

async function box(of: Locator) {
  return (await of.boundingBox())!;
}

// Takes hold near the top of a box, or with "edge" at its foot.
async function take(page: Page, of: Locator, edge = false) {
  const found = await box(of);
  const x = found.x + found.width / 2;
  const y = edge ? found.y + found.height - 3 : found.y + 10;
  await page.mouse.move(x, y);
  await page.mouse.down();
  return { x, y };
}

async function carry(
  page: Page,
  from: { x: number; y: number },
  dx: number,
  dy: number,
) {
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 5 });
}

async function drag(
  page: Page,
  of: Locator,
  dx: number,
  dy: number,
  edge = false,
) {
  const from = await take(page, of, edge);
  await carry(page, from, dx, dy);
  await page.mouse.up();
}

// From the middle of one day's column to the middle of another's.
const across = async (page: Page, from: string, to: string) =>
  (await box(list(page, to))).x - (await box(list(page, from))).x;

const patches = async (page: Page) =>
  (await received(page.request))
    .filter((one) => one.method === "PATCH")
    .map((one) => ({
      version: one.headers["if-match"],
      body: JSON.parse(one.body) as Record<string, unknown>,
    }));
const reads = async (page: Page) =>
  (await received(page.request)).filter((one) =>
    one.path.includes("/occurrences"),
  ).length;

// Answered, and on screen.
const saved = (page: Page, title = "Java lecture") =>
  expect(page.getByText(`${title} was changed.`)).toBeVisible();

// Long enough for a request or a navigation that should not happen.
const settle = (page: Page) => page.waitForTimeout(400);

async function theItem(request: APIRequestContext, title = "Java lecture") {
  return (await stored(request)).items.find((one) => one.title === title)!;
}

// Changes an item from somewhere else.
async function changeElsewhere(
  request: APIRequestContext,
  change: Record<string, unknown>,
) {
  const { items } = await stored(request);
  await stubHas(request, {
    items: items.map((one) => ({ ...one, ...change, version: 1 })),
  });
}

// --- 1, 2: moving -------------------------------------------------------------

test("1: dragged an hour down, in one request, with Undo", async ({
  page,
  request,
}) => {
  await has(request, lecture);
  await start(page, DAY);
  const card = link(page, "Java lecture");

  const from = await take(page, card);
  await carry(page, from, 0, HOUR);
  // While it is in hand, it says where it would go, and nothing is sent.
  await expect(card).toHaveAccessibleName(/10:00–12:00/);
  await expect(card.getByText("10:00–12:00")).toBeVisible();
  expect(await patches(page)).toEqual([]);
  await page.mouse.up();

  await saved(page);
  expect(await patches(page)).toEqual([
    {
      version: '"0"',
      body: {
        timezone: ZONE,
        startLocal: "2027-01-04T10:00",
        endLocal: "2027-01-04T12:00",
      },
    },
  ]);
  await expect(card).toHaveAccessibleName(/10:00–12:00/);
  // No click followed, which would have opened it.
  await expect(page).toHaveURL(DAY);

  await undoButton(page).click();

  await expect(card).toHaveAccessibleName(/09:00–11:00/);
  expect((await theItem(request)).startLocal).toBe("2027-01-04T09:00");
});

test("2: in Week, dragged to Thursday at the same times", async ({
  page,
  request,
}) => {
  await has(request, lecture);
  await start(page, WEEK);
  const thursday = "Thursday 7 January";

  await drag(
    page,
    link(page, "Java lecture"),
    await across(page, MONDAY, thursday),
    0,
  );

  await saved(page);
  expect((await patches(page))[0]!.body).toMatchObject({
    startLocal: "2027-01-07T09:00",
    endLocal: "2027-01-07T11:00",
  });
  await expect(link(list(page, thursday), "Java lecture")).toBeVisible();
  await expect(link(list(page, MONDAY), "Java lecture")).toHaveCount(0);
});

test("steps are the grid's, and a drop in place sends nothing", async ({
  page,
  request,
}) => {
  await has(request, event("Java lecture", "09:10", "10:10"));
  await start(page, DAY);
  const card = link(page, "Java lecture");

  // Far enough to be a drag, and less than half a step.
  await drag(page, card, 0, 6);
  // Out and back.
  const from = await take(page, card);
  await carry(page, from, 0, 100);
  await carry(page, from, 0, 0);
  await page.mouse.up();
  await settle(page);
  expect(await patches(page)).toEqual([]);
  await expect(page).toHaveURL(DAY);

  await drag(page, card, 0, 10);
  await saved(page);
  await expect(card).toHaveAccessibleName(/09:15–10:15/);
  await drag(page, card, 0, 15);
  await expect(card).toHaveAccessibleName(/09:30–10:30/);
});

// --- 3: the lower edge --------------------------------------------------------

test("3: the lower edge changes the end, never to under 15 minutes", async ({
  page,
  request,
}) => {
  await has(request, lecture);
  await start(page, DAY);
  const card = link(page, "Java lecture");

  const foot = await take(page, card, true);
  await carry(page, foot, 0, HOUR / 2);
  await expect(card).toHaveAccessibleName(/09:00–11:30/);
  await page.mouse.up();
  await saved(page);
  await expect(page.locator("[data-holding]")).toHaveCount(0);

  // Far above its start.
  await drag(page, card, 0, -3.5 * HOUR, true);

  await expect(card).toHaveAccessibleName(/09:00–09:15/);
  expect((await patches(page)).map((one) => one.body)).toEqual([
    {
      timezone: ZONE,
      startLocal: "2027-01-04T09:00",
      endLocal: "2027-01-04T11:30",
    },
    {
      timezone: ZONE,
      startLocal: "2027-01-04T09:00",
      endLocal: "2027-01-04T09:15",
    },
  ]);
  await expect(page).toHaveURL(DAY);
});

test("the lower edge reaches the next day in Week, and not in Day", async ({
  page,
  request,
}) => {
  await has(request, event("Java lecture", "14:00", "15:00"));
  await start(page, DAY);
  const card = link(page, "Java lecture");

  // Far below the foot of the grid, which scrolls until the day ends.
  const low = await take(page, card, true);
  await carry(page, low, 0, 600);
  await expect(card).toHaveAccessibleName(/14:00–00:00/);
  await page.mouse.up();
  await saved(page);
  await expect
    .poll(async () => (await theItem(request)).endLocal)
    .toBe("2027-01-05T00:00");

  await page.goto(WEEK);
  const first = link(list(page, MONDAY), "Java lecture");
  await first.scrollIntoViewIfNeeded();
  const tuesday = await across(page, MONDAY, "Tuesday 5 January");
  const foot = await take(page, first, true);
  const hours = await box(list(page, MONDAY));
  // To 01:00 on Tuesday.
  await carry(page, foot, tuesday, hours.y + HOUR - foot.y);
  await page.mouse.up();

  await expect
    .poll(async () => (await theItem(request)).endLocal)
    .toMatch(/^2027-01-05T0[01]:/);
  expect((await theItem(request)).startLocal).toBe("2027-01-04T14:00");
});

// --- 4: another zone ----------------------------------------------------------

test.describe("on a device in Toronto", () => {
  // Toronto's rules are the same in old and new time zone data.
  test.use({ timezoneId: "America/Toronto" });

  test("4: a Vancouver event moves an hour on its own clock", async ({
    page,
    request,
  }) => {
    await has(request, {
      ...event("Java lecture", "09:00", "10:00"),
      zone: "America/Vancouver",
    });
    await start(page, DAY);
    const card = link(page, "Java lecture");
    await expect(card).toHaveAccessibleName(/11:00–12:00/);

    await drag(page, card, 0, HOUR);

    await saved(page);
    expect((await patches(page))[0]!.body).toEqual({
      timezone: "America/Vancouver",
      startLocal: "2027-01-04T10:00",
      endLocal: "2027-01-04T11:00",
    });
    await expect(card).toHaveAccessibleName(
      /12:00–13:00 \(10:00–11:00 America\/Vancouver\)/,
    );
  });

  // 02:00 to 03:00 is skipped in Toronto on Sunday 14 March 2027, and in New
  // York, whose clock reads the same.
  for (const [what, edge, zone, time, where] of [
    ["a move", false, "America/Toronto", "03:00", ""],
    ["another end", true, "America/Toronto", "03:30", ""],
    [
      "another zone's",
      false,
      "America/New_York",
      "03:00",
      " (America/New_York)",
    ],
  ] as const) {
    test(`9: ${what} to a skipped time goes back and suggests one`, async ({
      page,
      request,
    }) => {
      await has(request, {
        ...event("Java lecture", "01:00", "01:30", "2027-03-14"),
        zone,
      });
      await start(page, "/calendar?day=2027-03-14");
      const card = link(page, "Java lecture");

      await drag(page, card, 0, HOUR, edge);

      await expect(alert(page)).toHaveText(
        `Java lecture was not changed, because the clocks skip that time. The next time they show is ${time} on Sunday 14 March${where}.`,
      );
      await expect(card).toHaveAccessibleName(/01:00–01:30/);
      expect((await theItem(request)).version).toBe(0);
      await expect(undoButton(page)).toHaveCount(0);
    });
  }
});

// --- 5: over midnight ---------------------------------------------------------

const night: Seed = {
  title: "Java lecture",
  start: "2027-01-05T23:00",
  end: "2027-01-06T01:00",
};

test("5: taken by its second part, both parts move", async ({
  page,
  request,
}) => {
  await has(request, night);
  await start(page, WEEK);
  const second = link(list(page, "Wednesday 6 January"), "Java lecture");
  await second.scrollIntoViewIfNeeded();

  await drag(
    page,
    second,
    await across(page, "Wednesday 6 January", "Thursday 7 January"),
    0,
  );

  await saved(page);
  expect((await patches(page))[0]!.body).toMatchObject({
    startLocal: "2027-01-06T23:00",
    endLocal: "2027-01-07T01:00",
  });
  for (const day of ["Wednesday 6 January", "Thursday 7 January"]) {
    await expect(link(list(page, day), "Java lecture")).toBeVisible();
  }
  await expect(
    link(list(page, "Tuesday 5 January"), "Java lecture"),
  ).toHaveCount(0);
});

test("only the last part has the lower edge", async ({ page, request }) => {
  await has(request, night);
  await start(page, WEEK);
  const first = link(list(page, "Tuesday 5 January"), "Java lecture");
  await first.scrollIntoViewIfNeeded();

  // The foot of the first part moves it, as the rest of it does.
  await drag(
    page,
    first,
    await across(page, "Tuesday 5 January", "Monday 4 January"),
    0,
    true,
  );

  await saved(page);
  expect((await patches(page))[0]!.body).toMatchObject({
    startLocal: "2027-01-04T23:00",
    endLocal: "2027-01-05T01:00",
  });
});

// --- 6: still a click ---------------------------------------------------------

test("6: a click, a 3 pixel movement and Enter each open the item", async ({
  page,
  request,
}) => {
  await has(request, lecture);
  await start(page, DAY);
  const { id } = await theItem(request);
  const opened = `/events/${id}?from=calendar&day=2027-01-04`;
  const card = link(page, "Java lecture");

  await card.click();
  await expect(page).toHaveURL(opened);
  await page.goBack();

  const from = await take(page, card);
  await carry(page, from, 2, 3);
  await page.mouse.up();
  await expect(page).toHaveURL(opened);
  await page.goBack();

  await card.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(opened);
  expect(await patches(page)).toEqual([]);
});

test("another button, or a key held, does not drag", async ({
  page,
  request,
}) => {
  await has(request, lecture);
  await start(page, DAY);
  const card = link(page, "Java lecture");

  // Let go well below the box, so that the browser sees no click either.
  const away = 4 * HOUR;
  for (const button of ["right", "middle"] as const) {
    const { x, y } = await box(card);
    await page.mouse.move(x + 20, y + 10);
    await page.mouse.down({ button });
    await page.mouse.move(x + 20, y + 10 + away, { steps: 3 });
    await expect(card).toHaveAccessibleName(/09:00–11:00/);
    await page.mouse.up({ button });
    await page.keyboard.press("Escape");
  }
  await page.keyboard.down("Shift");
  const from = await take(page, card);
  await carry(page, from, 0, away);
  await expect(card).toHaveAccessibleName(/09:00–11:00/);
  await page.mouse.up();
  await page.keyboard.up("Shift");

  await settle(page);
  expect(await patches(page)).toEqual([]);
});

// --- 7: given up --------------------------------------------------------------

// Counts what listens on the window, and notes the pointer last pressed.
const watchTheWindow = (page: Page) =>
  page.addInitScript(() => {
    const live = new Set<string>();
    const ids = new WeakMap<object, number>();
    let next = 0;
    const kinds = /^(pointer|click|keydown|scroll)/;
    const name = (type: string, listener: object, capture: unknown) => {
      if (!ids.has(listener)) ids.set(listener, next++);
      const captured =
        typeof capture === "boolean"
          ? capture
          : Boolean((capture as AddEventListenerOptions | undefined)?.capture);
      return `${type} ${ids.get(listener)} ${captured}`;
    };
    const add = window.addEventListener.bind(window);
    const remove = window.removeEventListener.bind(window);
    window.addEventListener = (type: string, ...rest: unknown[]) => {
      const [listener, options] = rest as [EventListener, boolean?];
      if (kinds.test(type)) live.add(name(type, listener, options));
      add(type, listener, options);
    };
    window.removeEventListener = (type: string, ...rest: unknown[]) => {
      const [listener, options] = rest as [EventListener, boolean?];
      if (kinds.test(type)) live.delete(name(type, listener, options));
      remove(type, listener, options);
    };
    const listening = () => [...live].map((one) => one.split(" ")[0]).sort();
    Object.assign(window, { listening });
    add(
      "pointerdown",
      (event) => Object.assign(window, { pressed: event.pointerId }),
      true,
    );
  });

// The test's own tool adds listeners the first time it measures and presses,
// so both happen once, pressing on nothing, before anything is counted.
async function listeningAtRest(page: Page) {
  await box(link(page, "Java lecture"));
  await page.mouse.click(2, 2);
  await settle(page);
  return listening(page);
}

const listening = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { listening: () => string[] }).listening(),
  );
const captured = (page: Page) =>
  page.evaluate(() => {
    const { pressed } = window as unknown as { pressed: number };
    return [...document.querySelectorAll("*")].filter((one) =>
      one.hasPointerCapture(pressed),
    ).length;
  });
const releaseCapture = (page: Page) =>
  page.evaluate(() => {
    const { pressed } = window as unknown as { pressed: number };
    for (const one of document.querySelectorAll("*")) {
      if (one.hasPointerCapture(pressed)) one.releasePointerCapture(pressed);
    }
  });

for (const [what, giveUp] of [
  ["Escape", (page: Page) => page.keyboard.press("Escape")],
  [
    "losing the capture",
    async (page: Page) => {
      await releaseCapture(page);
      // The browser says so with the pointer's next event.
      await page.mouse.move(600, 500);
    },
  ],
  [
    "a cancelled pointer",
    (page: Page) =>
      page.evaluate(() => {
        const { pressed } = window as unknown as { pressed: number };
        window.dispatchEvent(
          new PointerEvent("pointercancel", { pointerId: pressed }),
        );
      }),
  ],
] as const) {
  test(`7: ${what} puts it back, with no request and no click`, async ({
    page,
    request,
  }) => {
    await watchTheWindow(page);
    await has(request, lecture);
    await start(page, DAY);
    const card = link(page, "Java lecture");
    const was = await box(card);
    const before = await listeningAtRest(page);

    const from = await take(page, card);
    await carry(page, from, 0, HOUR);
    await expect(card).toHaveAccessibleName(/10:00–12:00/);
    await expect.poll(() => captured(page)).toBe(1);
    await giveUp(page);

    await expect(card).toHaveAccessibleName(/09:00–11:00/);
    expect(await box(card)).toEqual(was);
    expect(await captured(page)).toBe(0);
    // The button is still down, and moving does nothing more.
    await page.mouse.move(from.x, from.y + 2 * HOUR);
    await expect(card).toHaveAccessibleName(/09:00–11:00/);
    // A browser that cancels a pointer sends no click after it. This one was
    // told to, and still has its button down, so it lets go elsewhere.
    const where = what === "a cancelled pointer" ? 4 * HOUR : 0;
    await page.mouse.move(from.x, from.y + where);
    await page.mouse.up();
    await settle(page);
    await expect(page).toHaveURL(DAY);
    expect(await patches(page)).toEqual([]);
    expect(await listening(page)).toEqual(before);

    // The next click is an ordinary one.
    await card.click();
    await expect(page).toHaveURL(/\/events\//);
  });
}

test("7: a drop leaves nothing listening either", async ({ page, request }) => {
  await watchTheWindow(page);
  await has(request, lecture);
  await start(page, DAY);
  const before = await listeningAtRest(page);

  await drag(page, link(page, "Java lecture"), 0, HOUR);

  await saved(page);
  expect(await listening(page)).toEqual(before);
  expect(await captured(page)).toBe(0);
});

for (const [what, change, shows] of [
  [
    "Back to another view",
    (page: Page) => page.goBack(),
    "/calendar?day=2027-01-04",
  ],
  [
    "a narrow window",
    (page: Page) => page.setViewportSize({ width: 600, height: 800 }),
    WEEK,
  ],
] as const) {
  test(`7: ${what} during a drag ends it`, async ({ page, request }) => {
    await watchTheWindow(page);
    await has(request, lecture);
    await start(page, DAY);
    await nav(page, "Week").click();
    await expect(page).toHaveURL("/calendar");
    await nav(page, "Next week").click();
    await nav(page, "Previous week").click();
    await expect(page).toHaveURL(WEEK);
    if (what === "Back to another view") {
      // Back from the week is the day.
      await page.goto(DAY);
      await nav(page, "Week").click();
      await expect(page).toHaveURL("/calendar");
    }
    const address = page.url();
    const card = link(page, "Java lecture");
    await expect(card).toBeVisible();
    const before = await listeningAtRest(page);

    const from = await take(page, card);
    await carry(page, from, 0, HOUR);
    await expect(card).toHaveAccessibleName(/10:00–12:00/);
    await change(page);

    await expect(card).toHaveAccessibleName(/09:00–11:00/);
    await expect(page).toHaveURL(what === "a narrow window" ? address : shows);
    expect(await captured(page)).toBe(0);
    await page.mouse.up();
    await settle(page);
    expect(await listening(page)).toEqual(before);
    expect(await patches(page)).toEqual([]);
    await expect(page.locator("[data-holding]")).toHaveCount(0);
    await expect(page).toHaveURL(what === "a narrow window" ? address : shows);
  });
}

test("7: leaving Calendar during a drag ends it", async ({ page, request }) => {
  await watchTheWindow(page);
  await has(request, lecture);
  await page.clock.setFixedTime(NOW);
  await signIn(page);
  await nav(page, "Calendar").click();
  const card = link(page, "Java lecture");
  await expect(card).toBeVisible();
  const before = await listeningAtRest(page);

  const from = await take(page, card);
  await carry(page, from, 0, HOUR);
  await expect(card).toHaveAccessibleName(/10:00–12:00/);
  await page.goBack();

  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  await expect(card).toHaveAccessibleName(/09:00–11:00/);
  expect(await captured(page)).toBe(0);
  await page.mouse.up();
  await settle(page);
  expect(await listening(page)).toEqual(before);
  expect(await patches(page)).toEqual([]);
});

// --- 8, 10: refused, or unanswered --------------------------------------------

test("8: one changed elsewhere shows where it is now saved", async ({
  page,
  request,
}) => {
  await has(request, lecture);
  await start(page, DAY);
  const card = link(page, "Java lecture");
  await changeElsewhere(request, {
    startLocal: "2027-01-04T13:00",
    endLocal: "2027-01-04T15:00",
  });

  await drag(page, card, 0, HOUR);

  await expect(alert(page)).toHaveText(
    "Java lecture had changed, so your change was not saved. It is shown as it is now.",
  );
  await expect(card).toHaveAccessibleName(/13:00–15:00/);
  await expect(undoButton(page)).toHaveCount(0);
  expect((await theItem(request)).startLocal).toBe("2027-01-04T13:00");

  // From the version now shown, it can be dragged.
  await drag(page, card, 0, -HOUR);
  await saved(page);
  await expect(card).toHaveAccessibleName(/12:00–14:00/);
  await expect(alert(page)).toHaveCount(0);
});

test("one deleted elsewhere goes, and says so", async ({ page, request }) => {
  await has(request, lecture);
  await start(page, DAY);
  await stubHas(request, { items: [] });

  await drag(page, link(page, "Java lecture"), 0, HOUR);

  await expect(alert(page)).toHaveText(
    "Java lecture had been deleted, so your change was not saved.",
  );
  await expect(link(page, "Java lecture")).toHaveCount(0);
});

test("a year past 2100 is refused with the server's words", async ({
  page,
  request,
}) => {
  await has(request, event("Java lecture", "09:00", "11:00", "2100-12-31"));
  await start(page, "/calendar?week=2100-12-27");

  await drag(
    page,
    link(page, "Java lecture"),
    await across(page, "Friday 31 December", "Saturday 1 January"),
    0,
  );

  await expect(alert(page)).toHaveText(
    "Java lecture was not changed. Use a year from 2000 to 2100.",
  );
  await expect(
    link(list(page, "Friday 31 December"), "Java lecture"),
  ).toBeVisible();
});

for (const [how, what, times, version] of [
  ["loseAnswer", "saved", "10:00–12:00", 1],
  ["loseRequest", "not saved", "09:00–11:00", 0],
] as const) {
  test(`10: the answer is lost with the change ${what}`, async ({
    page,
    request,
  }) => {
    await has(request, lecture);
    await start(page, DAY);
    await stubWill(request, { items: how });
    const card = link(page, "Java lecture");

    await drag(page, card, 0, HOUR);

    await expect(alert(page)).toHaveText(
      "No answer. Your change to Java lecture may not have been saved.",
    );
    await expect(card).toHaveAccessibleName(new RegExp(times));
    expect((await theItem(request)).version).toBe(version);
    expect(await patches(page)).toHaveLength(1);
  });
}

test("while saving it stays where dropped, and only it cannot be dragged", async ({
  page,
  request,
}) => {
  await has(request, lecture, event("Lab", "13:00", "14:00"));
  await start(page, DAY);
  await stubWill(request, { items: "hold" });
  const card = link(page, "Java lecture");

  await drag(page, card, 0, HOUR);
  await expect(card).toHaveAccessibleName(/10:00–12:00/);
  await expect(card).toHaveCSS("cursor", "progress");
  await drag(page, card, 0, HOUR);
  await expect(card).toHaveAccessibleName(/10:00–12:00/);
  // Another one can be.
  await drag(page, link(page, "Lab"), 0, HOUR);
  await expect(link(page, "Lab")).toHaveAccessibleName(/14:00–15:00/);
  await settle(page);
  expect(await patches(page)).toHaveLength(2);

  await stubWill(request, { items: "ok" });
  await releaseHeld(request);

  await expect(undoButton(page)).toBeVisible();
  await expect(card).toHaveAccessibleName(/10:00–12:00/);
  await expect(card).not.toHaveCSS("cursor", "progress");
  expect((await theItem(request)).startLocal).toBe("2027-01-04T10:00");
});

test("saved, it stays in place even if it cannot be read again", async ({
  page,
  request,
}) => {
  await has(request, lecture);
  await start(page, DAY);
  await stubWill(request, { occurrences: "fails" });
  const card = link(page, "Java lecture");

  await drag(page, card, 0, HOUR);

  await saved(page);
  await expect(card).toHaveAccessibleName(/10:00–12:00/);
  // And can be dragged from its new version.
  await drag(page, card, 0, HOUR);
  await expect(card).toHaveAccessibleName(/11:00–13:00/);
  await expect.poll(async () => (await theItem(request)).version).toBe(2);
});

// --- 11: nothing moves under the hand -----------------------------------------

test("11: items read again during a drag wait until it ends", async ({
  page,
  request,
}) => {
  await has(request, lecture);
  await start(page, DAY);
  const card = link(page, "Java lecture");
  const from = await take(page, card);
  await carry(page, from, 0, HOUR);
  const count = await reads(page);
  await has(request, event("Lab", "13:00", "14:00"));
  await changeElsewhere(request, {});

  await page.evaluate(() => window.dispatchEvent(new Event("focus")));

  await expect.poll(() => reads(page)).toBeGreaterThan(count);
  await settle(page);
  await expect(card).toHaveAccessibleName(/10:00–12:00/);
  await expect(link(page, "Lab")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(link(page, "Lab")).toBeVisible();
  await expect(card).toHaveAccessibleName(/09:00–11:00/);
});

test("11: an answer that arrives during a drag waits until it ends", async ({
  page,
  request,
}) => {
  await has(request, lecture, event("Lab", "13:00", "14:00"));
  await start(page, DAY);
  await stubWill(request, { items: "hold" });
  await drag(page, link(page, "Java lecture"), 0, HOUR);
  const lab = link(page, "Lab");
  const from = await take(page, lab);
  await carry(page, from, 0, HOUR);
  const grid = await box(list(page, MONDAY));

  // Refused, which would put a message above the grid.
  await changeElsewhere(request, {});
  await stubWill(request, { items: "ok" });
  await releaseHeld(request);

  await settle(page);
  await expect(alert(page)).toHaveCount(0);
  expect(await box(list(page, MONDAY))).toEqual(grid);
  await expect(lab).toHaveAccessibleName(/14:00–15:00/);
  await page.keyboard.press("Escape");
  await expect(alert(page)).toContainText("Java lecture had changed");
});

// --- the grid under the pointer -----------------------------------------------

const scrolled = (page: Page) =>
  list(page, MONDAY).evaluate(
    (day) => day.closest("[style*='--days']")!.scrollTop,
  );

test("the grid scrolls near its lower and upper edges", async ({
  page,
  request,
}) => {
  await has(request, lecture);
  await start(page, DAY);
  const card = link(page, "Java lecture");
  const opened = await scrolled(page);
  const grid = await box(list(page, MONDAY).locator("xpath=../../.."));

  const from = await take(page, card);
  await page.mouse.move(from.x, grid.y + grid.height - 10, { steps: 5 });
  await expect.poll(() => scrolled(page)).toBeGreaterThan(opened + 200);
  // It follows the grid, with the pointer still.
  await expect(card).not.toHaveAccessibleName(/1[0-4]:\d\d–/);
  await page.mouse.move(from.x, grid.y + 50, { steps: 5 });
  // Not upwards of where it was picked up: that is where the pointer is now.
  await page.mouse.move(from.x, from.y - 30, { steps: 2 });
  const lowest = await scrolled(page);
  await page.mouse.move(from.x, grid.y + 45, { steps: 2 });
  await expect.poll(() => scrolled(page)).toBeLessThan(lowest - 200);
  await page.keyboard.press("Escape");
  await page.mouse.up();
});

test("the box follows the pointer when the wheel scrolls the grid", async ({
  page,
  request,
}) => {
  await has(request, lecture);
  await start(page, DAY);
  const card = link(page, "Java lecture");
  const from = await take(page, card);
  await carry(page, from, 0, HOUR);
  await expect(card).toHaveAccessibleName(/10:00–12:00/);

  await page.mouse.wheel(0, 2 * HOUR);

  await expect(card).toHaveAccessibleName(/12:00–14:00/);
  await page.mouse.up();
  await saved(page);
  expect((await theItem(request)).startLocal).toBe("2027-01-04T12:00");
});

test("a mouse press does not widen a box from under the pointer", async ({
  page,
  request,
}) => {
  await has(request, lecture, event("Lab", "09:30", "10:30"));
  await start(page, DAY);
  const card = link(page, "Java lecture");
  const was = await box(card);

  await take(page, card);

  expect(await box(card)).toEqual(was);
  await page.mouse.up();
});

test("a drag leaves no keyboard ring, or widened box, behind", async ({
  page,
  request,
}) => {
  await has(request, lecture, event("Lab", "09:30", "10:30"));
  await start(page, DAY);
  const card = link(page, "Java lecture");
  const was = await box(card);
  // Someone who was just using the keyboard.
  await page.keyboard.press("Escape");

  await drag(page, card, 0, 2 * HOUR);
  await saved(page);
  await settle(page);

  // Clear of the other one, it has the whole day. Moved back to share it, it
  // has half again.
  await drag(page, card, 0, -2 * HOUR);
  await expect(card).toHaveAccessibleName(/09:00–11:00/);
  await settle(page);
  expect((await box(card)).width).toBeCloseTo(was.width, 0);
  await expect(card).not.toBeFocused();
});

// --- 13: the small ones -------------------------------------------------------

test("13: a reminder and a 10 minute event each move", async ({
  page,
  request,
}) => {
  await has(
    request,
    { title: "Rent", type: "REMINDER", start: "2027-01-04T09:00" },
    event("Call", "13:00", "13:10"),
  );
  await start(page, DAY);

  // A reminder has no lower edge: its foot moves it too.
  await drag(page, link(page, "Rent"), 0, HOUR, true);
  await saved(page, "Rent");
  // From the middle of the shortest box.
  const call = await box(link(page, "Call"));
  await page.mouse.move(call.x + 40, call.y + call.height / 2);
  await page.mouse.down();
  await page.mouse.move(call.x + 40, call.y + call.height / 2 + HOUR, {
    steps: 5,
  });
  await page.mouse.up();
  await saved(page, "Call");

  expect((await patches(page)).map((one) => one.body)).toEqual([
    { timezone: ZONE, startLocal: "2027-01-04T10:00" },
    {
      timezone: ZONE,
      startLocal: "2027-01-04T14:00",
      endLocal: "2027-01-04T14:10",
    },
  ]);
});

// --- 12: touch, and a pen -----------------------------------------------------

// The events of a pointer that drags a box an hour down, made up in the page.
// Such a pointer is not really there to be captured, so capture is stubbed.
async function sendDrag(
  card: Locator,
  pointerType: "mouse" | "touch",
  types: ("pointerdown" | "pointermove" | "pointerup" | "pointercancel")[],
) {
  await card.evaluate(
    (element, { pointerType, types, hour }) => {
      Element.prototype.setPointerCapture = () => {};
      const { left, top } = element.getBoundingClientRect();
      const pressed = ((
        window as { pressedAt?: [number, number] }
      ).pressedAt ??= [left + 40, top + 10]);
      for (const type of types) {
        element.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            pointerId: 7,
            pointerType,
            isPrimary: true,
            button: 0,
            buttons: type === "pointerup" ? 0 : 1,
            clientX: pressed[0],
            clientY: pressed[1] + (type === "pointerdown" ? 0 : hour),
          }),
        );
      }
    },
    { pointerType, types, hour: HOUR },
  );
}

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 812 } });

  test("12: a finger moves nothing, and a tap opens", async ({
    page,
    request,
  }) => {
    await has(request, lecture);
    await start(page, DAY);
    const card = link(page, "Java lecture");

    // The same events from a mouse do drag it, so they can show a difference.
    await sendDrag(card, "mouse", ["pointerdown", "pointermove"]);
    await expect(card).toHaveAccessibleName(/10:00–12:00/);
    await sendDrag(card, "mouse", ["pointercancel"]);
    await expect(card).toHaveAccessibleName(/09:00–11:00/);

    await sendDrag(card, "touch", ["pointerdown", "pointermove"]);
    await settle(page);
    await expect(card).toHaveAccessibleName(/09:00–11:00/);
    await sendDrag(card, "touch", ["pointerup"]);
    await settle(page);
    expect(await patches(page)).toEqual([]);

    await card.tap({ position: { x: 40, y: 100 } });
    await expect(page).toHaveURL(/\/events\//);
  });

  test("12: a finger that drags over an item scrolls the grid", async ({
    page,
    request,
    browserName,
  }) => {
    test.skip(browserName !== "chromium", "Only Chromium can be swiped");
    await has(request, lecture);
    await start(page, DAY);
    const card = link(page, "Java lecture");
    const found = await box(card);
    const opened = await scrolled(page);

    // A real finger, as far as the browser can tell, one step at a time.
    // Chromium's own Input.synthesizeScrollGesture scrolls nothing on Linux.
    const session = await page.context().newCDPSession(page);
    const x = found.x + found.width / 2;
    const y = found.y + 100;
    const touch = (type: "touchStart" | "touchMove", up: number) =>
      session.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: [{ x, y: y - up }],
      });
    await touch("touchStart", 0);
    for (let up = 12; up <= HOUR * 1.5; up += 12) await touch("touchMove", up);
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });

    await expect.poll(() => scrolled(page)).toBeGreaterThan(opened + 40);
    await settle(page);
    await expect(card).toHaveAccessibleName(/09:00–11:00/);
    expect(await patches(page)).toEqual([]);
    await expect(page).toHaveURL(DAY);
  });
});

test("a pen drags as a mouse does", async ({ page, request, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chromium can be given a pen");
  await has(request, lecture);
  await start(page, DAY);
  const found = await box(link(page, "Java lecture"));
  const session = await page.context().newCDPSession(page);
  const send = (
    type: "mousePressed" | "mouseMoved" | "mouseReleased",
    y: number,
  ) =>
    session.send("Input.dispatchMouseEvent", {
      type,
      x: found.x + 40,
      y,
      button: "left",
      buttons: type === "mouseReleased" ? 0 : 1,
      clickCount: 1,
      pointerType: "pen",
    });

  await send("mousePressed", found.y + 10);
  await send("mouseMoved", found.y + 10 + HOUR);
  await send("mouseReleased", found.y + 10 + HOUR);

  await saved(page);
  expect(await patches(page)).toHaveLength(1);
});
