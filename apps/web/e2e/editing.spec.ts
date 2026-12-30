// CAL-03W acceptance cases 1 to 18, numbered as in the ticket.
import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test,
} from "@playwright/test";
import { randomUUID } from "node:crypto";
import { fillLogin, signIn } from "./sign-in";
import {
  received,
  releaseHeld,
  resetStub,
  stored,
  stubHas,
  stubWill,
} from "./stub-control";
import { tabKey } from "./tab-key";

// Monday 4 January 2027, early in the morning.
const NOW = "2027-01-04T08:00:00-07:00";
const TITLE = "Java lecture";
const CHANGED = "Java lecture was changed.";
const DELETED = "Java lecture was deleted.";
const CHANGED_SINCE = "This event has changed since you opened it.";

test.use({
  timezoneId: "America/Vancouver",
  viewport: { width: 1280, height: 800 },
});

test.beforeEach(async ({ request }) => {
  await resetStub(request);
});

type Seed = {
  title?: string;
  start?: string;
  end?: string;
  zone?: string;
  category?: string;
  location?: string | null;
  description?: string | null;
};

// An event as if saved earlier.
async function has(request: APIRequestContext, seed: Seed = {}) {
  const {
    title = TITLE,
    start = "2027-01-04T09:00",
    end = "2027-01-04T11:00",
    zone = "America/Vancouver",
    category = "School",
    location = "Room 12",
    description = "Bring a laptop",
  } = seed;
  const { categories, items } = await stored(request);
  const id = randomUUID();
  await stubHas(request, {
    items: [
      ...items,
      {
        id,
        type: "EVENT",
        title,
        allDay: false,
        startDate: null,
        endDate: null,
        timezone: zone,
        startLocal: start,
        endLocal: end,
        // The stub works out what it answers from the readings.
        startAt: "",
        endAt: "",
        categoryId: categories.find((one) => one.name === category)?.id ?? null,
        countsTowardWorkload: true,
        blocksAvailability: true,
        description,
        location,
        version: 0,
      },
    ],
  });
  return id;
}

// Changes it from somewhere else, as another device would.
async function changedElsewhere(
  request: APIRequestContext,
  change: { title?: string; startLocal?: string; endLocal?: string },
) {
  const { items } = await stored(request);
  await stubHas(request, {
    items: items.map((one) => ({
      ...one,
      ...change,
      version: one.version + 1,
    })),
  });
}

const deletedElsewhere = (request: APIRequestContext) =>
  stubHas(request, { items: [] });

const heading = (page: Page, name: string) =>
  page.getByRole("heading", { name, exact: true });
const navLink = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Main" }).getByRole("link", { name });
const card = (page: Page, title = TITLE) =>
  page
    .getByRole("main")
    .getByRole("list")
    .getByRole("link", { name: new RegExp(title) });
const field = (page: Page, label: string) =>
  page.getByLabel(label, { exact: true });
const zone = (page: Page) => page.getByRole("combobox", { name: "Time zone" });
const category = (page: Page) =>
  page.getByRole("combobox", { name: "Category" });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const save = (page: Page) => button(page, "Save");
const remove = (page: Page) => button(page, "Delete");
const undo = (page: Page) => button(page, "Undo");
const changedPanel = (page: Page) =>
  page.getByRole("group", { name: CHANGED_SINCE });

async function start(page: Page) {
  await page.clock.setFixedTime(NOW);
  await signIn(page);
}

// Opens the event's page the way a person does, so that nothing reloads.
async function open(page: Page, from: "Today" | "Calendar" = "Today") {
  if (from === "Calendar") {
    await navLink(page, "Calendar").click();
    await expect(heading(page, "Calendar")).toBeVisible();
  }
  await card(page).click();
  await expect(save(page)).toBeVisible();
}

const changes = async (page: Page, method: "PATCH" | "DELETE") =>
  (await received(page.request)).filter(
    (one) => one.method === method && one.path.startsWith("/api/v1/items/"),
  );

const bodies = async (page: Page) =>
  (await changes(page, "PATCH")).map((one) => JSON.parse(one.body) as object);

const theItem = async (request: APIRequestContext) =>
  (await stored(request)).items[0];

async function expectFields(page: Page, expected: Record<string, string>) {
  for (const [label, value] of Object.entries(expected)) {
    await expect(field(page, label)).toHaveValue(value);
  }
}

// Words that must never be in the address or kept by the browser.
const written = (page: Page) =>
  page.evaluate(async () =>
    JSON.stringify([
      location.href,
      history.state,
      { ...localStorage },
      { ...sessionStorage },
      (await indexedDB.databases()).length,
      document.cookie,
    ]),
  );

const fitsAcross = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth <=
      document.documentElement.clientWidth,
  );

test.describe("with a touch screen", () => {
  test.use({ hasTouch: true });

  for (const from of ["Today", "Calendar"] as const) {
    for (const way of ["a mouse", "Enter", "touch"] as const) {
      test(`1: ${way} opens the event from ${from}`, async ({
        page,
        request,
      }) => {
        const id = await has(request);
        await start(page);
        if (from === "Calendar") await navLink(page, "Calendar").click();
        await expect(heading(page, from)).toBeVisible();

        const link = card(page);
        await expect(link).toHaveCount(1);
        await expect(link).toHaveAccessibleName(
          "Java lecture, Monday 4 January, 09:00–11:00, School, Room 12",
        );
        await expect(link.getByText("Room 12")).toBeVisible();
        if (way === "a mouse") await link.click();
        else if (way === "touch") await link.tap();
        else await link.press("Enter");

        await expect(page).toHaveURL(
          from === "Today"
            ? `/events/${id}?from=today`
            : `/events/${id}?from=calendar&week=2027-01-04`,
        );
        await expect(heading(page, "Edit event")).toBeVisible();
        await expect(page).toHaveTitle("Event · GetShitDone");
        await expectFields(page, {
          Title: TITLE,
          "Start date": "2027-01-04",
          "Start time": "09:00",
          "End date": "2027-01-04",
          "End time": "11:00",
          Location: "Room 12",
          Description: "Bring a laptop",
        });
        await expect(zone(page)).toHaveValue("America/Vancouver");
        const { categories } = await stored(request);
        await expect(category(page)).toHaveValue(
          categories.find((one) => one.name === "School")!.id,
        );
        expect(await written(page)).not.toContain("Java");
      });
    }
  }
});

for (const { from, back } of [
  { from: "Today", back: "/" },
  { from: "Calendar", back: "/calendar?week=2027-01-04" },
] as const) {
  test(`2 and 3: from ${from}, 09:00 becomes 10:00, and Undo puts it back`, async ({
    page,
    request,
  }) => {
    await has(request);
    await start(page);
    await open(page, from);
    await page.evaluate(() => Object.assign(window, { notReloaded: true }));

    await field(page, "Start time").fill("10:00");
    await save(page).click();

    await expect(page).toHaveURL(back);
    await expect(card(page)).toHaveAccessibleName(/10:00–12:00/);
    await expect(page.getByText(CHANGED)).toBeVisible();
    await expect(page.getByText("was saved")).toHaveCount(0);
    const [sent, ...more] = await changes(page, "PATCH");
    expect(more).toEqual([]);
    expect(sent!.headers["if-match"]).toBe('"0"');
    expect(sent!.headers["x-xsrf-token"]).toBeTruthy();
    expect(JSON.parse(sent!.body)).toEqual({
      timezone: "America/Vancouver",
      startLocal: "2027-01-04T10:00",
      endLocal: "2027-01-04T12:00",
    });

    await undo(page).click();

    await expect(page.getByText("Undone.")).toBeVisible();
    await expect(undo(page)).toHaveCount(0);
    await expect(card(page)).toHaveAccessibleName(/09:00–11:00/);
    expect(await page.evaluate(() => "notReloaded" in window)).toBe(true);
  });
}

test("3: Undo on an event's own page fills it with what came back", async ({
  page,
  request,
}) => {
  await has(request);
  await start(page);
  await open(page);
  await field(page, "Title").fill("Java lab");
  await save(page).click();
  await card(page, "Java lab").click();
  await expect(field(page, "Title")).toHaveValue("Java lab");

  await undo(page).click();

  await expect(field(page, "Title")).toHaveValue(TITLE);
});

test("4: only the title is sent when only it changed", async ({
  page,
  request,
}) => {
  await has(request);
  await start(page);
  await open(page);

  await field(page, "Title").fill("Java lab");
  await save(page).click();

  await expect(card(page, "Java lab")).toBeVisible();
  expect(await bodies(page)).toEqual([{ title: "Java lab" }]);
});

test("4: a cleared location and category are sent as null", async ({
  page,
  request,
}) => {
  await has(request);
  await start(page);
  await open(page);

  await field(page, "Location").fill("");
  await category(page).selectOption("");
  await save(page).click();

  await expect(page).toHaveURL("/");
  expect(await bodies(page)).toEqual([{ categoryId: null, location: null }]);
});

test("5: with nothing changed, Save sends nothing and says nothing", async ({
  page,
  request,
}) => {
  await has(request);
  await start(page);
  await open(page, "Calendar");
  await field(page, "Title").fill("Other");
  await field(page, "Title").fill(TITLE);

  await save(page).click();

  await expect(page).toHaveURL("/calendar?week=2027-01-04");
  await expect(card(page)).toBeVisible();
  expect(await changes(page, "PATCH")).toEqual([]);
  await expect(undo(page)).toHaveCount(0);
  await expect(page.getByText(/was (saved|changed)/)).toHaveCount(0);
});

test("6: Calendar opens on the week the event moved to", async ({
  page,
  request,
}) => {
  await has(request);
  await start(page);
  await open(page, "Calendar");

  await field(page, "Start date").fill("2027-01-13");
  await save(page).click();

  await expect(page).toHaveURL("/calendar?week=2027-01-11");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(
    "11 to 17 January 2027",
  );
  await expect(card(page)).toBeVisible();
});

test("7: Delete removes it at once, and Undo brings it back", async ({
  page,
  request,
}) => {
  await has(request);
  await start(page);
  await open(page, "Calendar");
  page.on("dialog", () => {
    throw new Error("Nothing should be asked");
  });

  await remove(page).click();

  await expect(page).toHaveURL("/calendar?week=2027-01-04");
  await expect(page.getByText("No events this week.")).toBeVisible();
  await expect(page.getByText(DELETED)).toBeVisible();
  const [sent, ...more] = await changes(page, "DELETE");
  expect(more).toEqual([]);
  expect(sent!.headers["if-match"]).toBe('"0"');

  await undo(page).click();

  await expect(card(page)).toBeVisible();
  expect((await theItem(request))!.title).toBe(TITLE);
});

// Two tabs open the same event, and the second one saves first.
async function twoTabs(page: Page, request: APIRequestContext) {
  await has(request);
  await start(page);
  await open(page);
  const other = await page.context().newPage();
  await other.clock.setFixedTime(NOW);
  await other.goto(page.url());
  await field(other, "Title").fill("Java tutorial");
  await save(other).click();
  await expect(card(other, "Java tutorial")).toBeVisible();

  await field(page, "Title").fill("Java lab");
  await save(page).click();

  await expect(changedPanel(page)).toBeFocused();
  const mine = changedPanel(page).getByRole("list", { name: "Your changes" });
  await expect(mine).toContainText("Yours: Java lab");
  await expect(mine).toContainText("Saved: Java tutorial");
  await expect(field(page, "Title")).toHaveValue("Java lab");
  expect((await theItem(request))!.title).toBe("Java tutorial");
}

test("8: after a 412, Save my changes saves them", async ({
  page,
  request,
}) => {
  await twoTabs(page, request);

  await button(page, "Save my changes").click();

  await expect(page).toHaveURL("/");
  await expect(card(page, "Java lab")).toBeVisible();
  const sent = await changes(page, "PATCH");
  expect(sent.map((one) => one.headers["if-match"])).toEqual([
    '"0"',
    '"0"',
    '"1"',
  ]);
  expect((await theItem(request))!.title).toBe("Java lab");
});

test("8: after a 412, Use the saved version fills the form with it", async ({
  page,
  request,
}) => {
  await twoTabs(page, request);

  await button(page, "Use the saved version").click();

  await expect(field(page, "Title")).toHaveValue("Java tutorial");
  await expect(field(page, "Title")).toBeFocused();
  await expect(changedPanel(page)).toHaveCount(0);
  await save(page).click();
  await expect(page).toHaveURL("/");
  // Nothing was left to send.
  expect(await changes(page, "PATCH")).toHaveLength(2);
});

test("8: a second 412 shows the newest version", async ({ page, request }) => {
  await has(request);
  await start(page);
  await open(page);
  await changedElsewhere(request, { title: "Second" });
  await field(page, "Title").fill("Mine");
  await save(page).click();
  await expect(changedPanel(page)).toContainText("Saved: Second");
  await changedElsewhere(request, { title: "Third" });

  await button(page, "Save my changes").click();

  await expect(changedPanel(page)).toContainText("Saved: Third");
  await button(page, "Save my changes").click();
  await expect(card(page, "Mine")).toBeVisible();
});

test("9: a time changed elsewhere and a title changed here both remain", async ({
  page,
  request,
}) => {
  await has(request);
  await start(page);
  await open(page);
  await changedElsewhere(request, {
    startLocal: "2027-01-04T13:00",
    endLocal: "2027-01-04T14:00",
  });

  await field(page, "Title").fill("Java lab");
  await save(page).click();
  await expect(
    changedPanel(page).getByRole("list", { name: "Also changed" }),
  ).toContainText("Monday 4 January 2027, 13:00 to 14:00 (America/Vancouver)");
  await button(page, "Save my changes").click();

  await expect(card(page, "Java lab")).toHaveAccessibleName(/13:00–14:00/);
  expect((await bodies(page)).at(-1)).toEqual({ title: "Java lab" });
  expect(await theItem(request)).toMatchObject({
    title: "Java lab",
    startLocal: "2027-01-04T13:00",
  });
});

test("9: a change already made elsewhere counts as saved", async ({
  page,
  request,
}) => {
  await has(request);
  await start(page);
  await open(page);
  await changedElsewhere(request, { title: "Java lab" });

  await field(page, "Title").fill("Java lab");
  await field(page, "Location").fill("Room 12 ");
  await save(page).click();

  await expect(page).toHaveURL("/");
  await expect(changedPanel(page)).toHaveCount(0);
  await expect(page.getByText("Java lab was saved.")).toBeVisible();
  await expect(undo(page)).toHaveCount(0);
});

test("9: after a 412, a saved event that already matches counts as saved", async ({
  page,
  request,
}) => {
  await has(request);
  await start(page);
  await open(page);
  await field(page, "Title").fill("Java lab");
  // As when the same change lands between the refusal and the reading again.
  await page.route("**/api/v1/items/*", async (route) => {
    if (route.request().method() !== "PATCH") return route.fallback();
    await changedElsewhere(request, { title: "Java lab" });
    await route.fulfill({
      status: 412,
      contentType: "application/problem+json",
      body: JSON.stringify({ code: "CHANGED_SINCE" }),
    });
  });

  await save(page).click();

  await expect(page).toHaveURL("/");
  await expect(page.getByText("Java lab was saved.")).toBeVisible();
});

test("10: saving an event deleted elsewhere keeps the typed text", async ({
  page,
  request,
}) => {
  await has(request);
  await start(page);
  await open(page);
  await field(page, "Title").fill("Java lab");
  await field(page, "Description").fill("Typed here");
  await deletedElsewhere(request);

  await save(page).click();

  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "This event was deleted.",
  );
  await expectFields(page, { Title: "Java lab", Description: "Typed here" });
  await expect(save(page)).toHaveCount(0);
  await page.getByRole("link", { name: "Back to Today" }).click();
  await expect(page.getByText("No events today.")).toBeVisible();
});

test("10: deleting an event deleted elsewhere counts as deleted", async ({
  page,
  request,
}) => {
  await has(request);
  await start(page);
  await open(page);
  await deletedElsewhere(request);

  await remove(page).click();

  await expect(page).toHaveURL("/");
  await expect(page.getByText("No events today.")).toBeVisible();
  await expect(undo(page)).toHaveCount(0);
});

test("10: Delete after a 412 shows the event, and asks again", async ({
  page,
  request,
}) => {
  await has(request);
  await start(page);
  await open(page);
  await changedElsewhere(request, { title: "Java lab" });

  await remove(page).click();

  const now = changedPanel(page).getByRole("list", { name: "The saved event" });
  await expect(now).toContainText("Title: Java lab");
  await expect(now).toContainText("Location: Room 12");
  expect((await stored(request)).items).toHaveLength(1);
  await button(page, "Keep it").click();
  await expect(remove(page)).toBeFocused();
  await expect(field(page, "Title")).toHaveValue("Java lab");

  await changedElsewhere(request, { title: "Java exam" });
  await remove(page).click();
  await button(page, "Delete this version").click();

  await expect(page).toHaveURL("/");
  await expect(page.getByText("Java exam was deleted.")).toBeVisible();
  expect((await stored(request)).items).toEqual([]);
});

test("11: a save whose answer is lost succeeds when sent again", async ({
  page,
  request,
}) => {
  await has(request);
  await start(page);
  await open(page);
  await stubWill(request, { items: "loseAnswer" });
  await field(page, "Title").fill("Java lab");
  await save(page).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Something went wrong",
  );
  await expect(field(page, "Title")).toHaveValue("Java lab");
  await stubWill(request, { items: "ok" });

  await save(page).click();

  await expect(page).toHaveURL("/");
  await expect(card(page, "Java lab")).toBeVisible();
  await expect(page.getByText("Java lab was changed.")).toBeVisible();
  const [first, second] = await changes(page, "PATCH");
  expect(second!.body).toBe(first!.body);
  expect(second!.headers["if-match"]).toBe(first!.headers["if-match"]);
  expect((await theItem(request))!.version).toBe(1);
  await undo(page).click();
  await expect(card(page)).toBeVisible();
});

test("11: with no undo left for a save sent again, it says it was saved", async ({
  page,
  request,
}) => {
  await has(request);
  await start(page);
  await open(page);
  await loseSave(page, request, "loseAnswer", "Java lab");
  // It has changed again since, though not in what was sent.
  await changedElsewhere(request, {});

  await save(page).click();

  await expect(page).toHaveURL("/");
  await expect(page.getByText("Java lab was saved.")).toBeVisible();
  await expect(undo(page)).toHaveCount(0);
});

// Saves a title, hears nothing back, and leaves the stub answering again.
async function loseSave(
  page: Page,
  request: APIRequestContext,
  how: "loseAnswer" | "loseRequest",
  title: string,
) {
  await stubWill(request, { items: how });
  await field(page, "Title").fill(title);
  await save(page).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Something went wrong",
  );
  await stubWill(request, { items: "ok" });
}

const sentTitles = async (page: Page) =>
  (await changes(page, "PATCH")).map((one) => [
    one.headers["if-match"],
    (JSON.parse(one.body) as { title?: string }).title,
  ]);

// The title becomes "Java lab", which is saved but not heard of, and then the
// old title is typed again.
async function savedThenReverted(page: Page, request: APIRequestContext) {
  await has(request);
  await start(page);
  await open(page);
  await loseSave(page, request, "loseAnswer", "Java lab");
  await field(page, "Title").fill(TITLE);
  expect((await theItem(request))!.title).toBe("Java lab");
}

test("11: old text put back after a lost save is still sent", async ({
  page,
  request,
}) => {
  await savedThenReverted(page, request);

  await save(page).click();

  const mine = changedPanel(page).getByRole("list", { name: "Your changes" });
  await expect(mine).toContainText(`Yours: ${TITLE}`);
  await expect(mine).toContainText("Saved: Java lab");
  await expect(
    changedPanel(page).getByRole("list", { name: "Also changed" }),
  ).toHaveCount(0);
  await button(page, "Save my changes").click();
  await expect(page).toHaveURL("/");
  await expect(card(page)).toBeVisible();
  expect(await sentTitles(page)).toEqual([
    ['"0"', "Java lab"],
    ['"0"', TITLE],
    ['"1"', TITLE],
  ]);
  expect((await theItem(request))!.title).toBe(TITLE);
});

test("11: old text put back after a save that never arrived", async ({
  page,
  request,
}) => {
  await has(request);
  await start(page);
  await open(page);
  await loseSave(page, request, "loseRequest", "Java lab");
  await field(page, "Title").fill(TITLE);

  await save(page).click();

  await expect(page).toHaveURL("/");
  await expect(page.getByText("Java lecture was saved.")).toBeVisible();
  expect(await sentTitles(page)).toEqual([
    ['"0"', "Java lab"],
    ['"0"', TITLE],
  ]);
  expect(await theItem(request)).toMatchObject({ title: TITLE, version: 0 });
});

test("11: two lost saves of different fields are both still sent", async ({
  page,
  request,
}) => {
  await has(request);
  await start(page);
  await open(page);
  await loseSave(page, request, "loseRequest", "Java lab");
  await field(page, "Location").fill("Room 3");
  await loseSave(page, request, "loseRequest", TITLE);
  await field(page, "Location").fill("Room 12");

  await save(page).click();

  await expect(page).toHaveURL("/");
  expect((await bodies(page)).at(-1)).toEqual({
    title: TITLE,
    location: "Room 12",
  });
});

test("11: the saved version ends what was waiting for an answer", async ({
  page,
  request,
}) => {
  await savedThenReverted(page, request);
  await save(page).click();

  await button(page, "Use the saved version").click();

  await expect(field(page, "Title")).toHaveValue("Java lab");
  await save(page).click();
  await expect(page).toHaveURL("/");
  expect(await changes(page, "PATCH")).toHaveLength(2);
});

test("11: keeping an event after a lost save keeps the text put back", async ({
  page,
  request,
}) => {
  await savedThenReverted(page, request);
  await remove(page).click();

  await button(page, "Keep it").click();

  await expect(field(page, "Title")).toHaveValue(TITLE);
  await save(page).click();
  await expect(changedPanel(page)).toContainText("Saved: Java lab");
});

test("11: a deletion whose answer is lost succeeds, and can be undone", async ({
  page,
  request,
}) => {
  await has(request);
  await start(page);
  await open(page);
  await stubWill(request, { items: "loseAnswer" });
  await remove(page).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Something went wrong",
  );
  await stubWill(request, { items: "ok" });

  await remove(page).click();

  await expect(page).toHaveURL("/");
  await expect(page.getByText(DELETED)).toBeVisible();
  expect(await changes(page, "DELETE")).toHaveLength(2);
  await undo(page).click();
  await expect(card(page)).toBeVisible();
});

test("11: pressing again while it is out sends once", async ({
  page,
  request,
}) => {
  await has(request);
  await start(page);
  await open(page);
  await stubWill(request, { items: "hold" });
  await field(page, "Title").fill("Java lab");

  await save(page).click();
  // Playwright will not click an aria-disabled button unless forced.
  await button(page, "Saving…").click({ force: true });
  await remove(page).click({ force: true });
  await releaseHeld(request);

  await expect(page).toHaveURL("/");
  expect(await changes(page, "PATCH")).toHaveLength(1);
  expect(await changes(page, "DELETE")).toEqual([]);
});

test("12: a skipped time and an empty title are refused beside their fields", async ({
  page,
  request,
}) => {
  // Vancouver's clocks no longer change, and Toronto's still do.
  await has(request, { zone: "America/Toronto" });
  await start(page);
  await page.goto(`/events/${(await theItem(request))!.id}`);
  await field(page, "Title").fill("");
  await field(page, "Start date").fill("2027-03-14");
  await field(page, "Start time").fill("02:30");

  await save(page).click();

  await expect(field(page, "Title")).toHaveAccessibleDescription(
    "Enter a title",
  );
  await expect(field(page, "Title")).toBeFocused();
  await expect(field(page, "Start time")).toHaveAccessibleDescription(
    "The clocks skip this time",
  );
  await field(page, "Title").fill(TITLE);
  await button(page, "Start at 03:30").click();
  await expect(field(page, "Start time")).toHaveValue("03:30");
  expect((await theItem(request))!.version).toBe(0);
});

test("12: a category that has gone, and an empty time, as in Add event", async ({
  page,
  request,
}) => {
  await has(request, { category: "Work" });
  await start(page);
  await open(page);
  await category(page).selectOption({ label: "School" });
  const { categories } = await stored(request);
  await stubHas(request, {
    categories: categories.filter((one) => one.name !== "School"),
  });

  await save(page).click();

  await expect(category(page)).toHaveAccessibleDescription(
    "Choose a category from the list",
  );
  await expect(category(page)).toBeFocused();

  await field(page, "End time").fill("");
  await save(page).click();
  await expect(field(page, "End time")).toHaveAccessibleDescription(
    "Enter an end date and time",
  );
  await expect(field(page, "End time")).toBeFocused();
  expect(await changes(page, "PATCH")).toHaveLength(1);
});

test("13: a deleted category comes back, with its color on the events", async ({
  page,
  request,
}) => {
  await has(request);
  await start(page);
  await expect(card(page)).toHaveCSS("background-color", "rgb(37, 99, 235)");
  await navLink(page, "Settings").click();
  await button(page, "Delete School").click();
  await button(page, "Yes, delete").click();
  await expect(button(page, "Delete School")).toHaveCount(0);
  await expect(page.getByText("School was deleted.")).toBeVisible();

  await undo(page).click();

  await expect(button(page, "Delete School")).toBeVisible();
  await navLink(page, "Today").click();
  await expect(card(page)).toHaveCSS("background-color", "rgb(37, 99, 235)");
  await expect(card(page)).toHaveAccessibleName(/School/);
});

// Deletes the event with a clock the test can move.
async function deleteWithClock(page: Page, request: APIRequestContext) {
  await has(request);
  await page.clock.install({ time: new Date(NOW) });
  await signIn(page);
  await open(page);
  await remove(page).click();
  await expect(page.getByText(DELETED)).toBeVisible();
  // Away from where the message is.
  await page.mouse.move(0, 0);
}

test("14: an untouched Undo message goes after 30 seconds", async ({
  page,
  request,
}) => {
  await deleteWithClock(page, request);

  await page.clock.runFor(25_000);
  await expect(undo(page)).toBeVisible();
  await page.clock.runFor(6_000);

  await expect(undo(page)).toHaveCount(0);
  await expect(page.getByText(DELETED)).toHaveCount(0);
});

test("14: it stays while it has focus, and goes when focus leaves", async ({
  page,
  request,
}) => {
  await deleteWithClock(page, request);
  await undo(page).focus();

  await page.clock.runFor(60_000);
  await expect(undo(page)).toBeFocused();
  await navLink(page, "Calendar").focus();

  await expect(undo(page)).toHaveCount(0);
  await expect(navLink(page, "Calendar")).toBeFocused();
});

test("14: it stays while the pointer is over it", async ({ page, request }) => {
  await deleteWithClock(page, request);
  await page.getByText(DELETED).hover();

  await page.clock.runFor(60_000);
  await expect(undo(page)).toBeVisible();
  await page.mouse.move(0, 0);

  await expect(undo(page)).toHaveCount(0);
});

test("14: it stays while moving between pages, and only the latest is offered", async ({
  page,
  request,
}) => {
  await has(request);
  await has(request, {
    title: "Gym",
    start: "2027-01-04T17:00",
    end: "2027-01-04T18:00",
  });
  await start(page);
  await open(page);
  await remove(page).click();
  await navLink(page, "Settings").click();
  await expect(page.getByText(DELETED)).toBeVisible();
  await navLink(page, "Today").click();
  await card(page, "Gym").click();
  await remove(page).click();

  await expect(page.getByText("Gym was deleted.")).toBeVisible();
  await expect(page.getByText(DELETED)).toHaveCount(0);
  await expect(undo(page)).toHaveCount(1);
});

test("14: an Undo that is too late says so", async ({ page, request }) => {
  await has(request);
  await start(page);
  await open(page);
  await field(page, "Title").fill("Java lab");
  await save(page).click();
  await expect(page.getByText("Java lab was changed.")).toBeVisible();
  await changedElsewhere(request, { title: "Java exam" });

  await undo(page).click();

  await expect(page.getByText("This can no longer be undone.")).toBeVisible();
  await expect(undo(page)).toHaveCount(0);
  await expect(card(page, "Java exam")).toBeVisible();
});

test("14: an Undo without an answer can be tried again", async ({
  page,
  request,
}) => {
  await has(request);
  await start(page);
  await open(page);
  await remove(page).click();
  await stubWill(request, { undo: "loseAnswer" });

  await undo(page).click();

  await expect(page.getByText("Could not undo.")).toBeVisible();
  await stubWill(request, { undo: "ok" });
  await button(page, "Try again").click();
  await expect(page.getByText("Undone.")).toBeVisible();
  await expect(card(page)).toHaveCount(1);
});

test("15: after logging out, Back shows no title", async ({
  page,
  request,
}) => {
  await has(request);
  await start(page);
  await open(page);
  await remove(page).click();
  await expect(page.getByText(DELETED)).toBeVisible();

  await button(page, "Log out").click();
  await expect(heading(page, "Log in")).toBeVisible();
  expect(await page.content()).not.toContain("Java");
  await page.goBack();

  await expect(page).toHaveURL(/\/login/);
  await expect(heading(page, "Log in")).toBeVisible();
  expect(await page.content()).not.toContain("Java");
  // Nor after logging in again: the message was not kept.
  await fillLogin(page);
  await expect(heading(page, "Today")).toBeVisible();
  await expect(page.getByText(DELETED)).toHaveCount(0);
});

test("15: a page brought back by the browser has no message", async ({
  page,
  request,
}) => {
  await has(request);
  await start(page);
  await open(page);
  await remove(page).click();
  await expect(page.getByText(DELETED)).toBeVisible();

  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent("pagehide")),
  );
  expect(await page.content()).not.toContain("Java");
  await page.evaluate(() =>
    window.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: true }),
    ),
  );

  await expect(page.getByText("No events today.")).toBeVisible();
  expect(await page.content()).not.toContain("Java");
});

test("16: a failed read offers to try again", async ({ page, request }) => {
  await has(request);
  await start(page);
  await stubWill(request, { itemReads: "fails" });
  await card(page).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Something went wrong",
  );
  await stubWill(request, { itemReads: "ok" });

  await button(page, "Try again").click();

  await expect(field(page, "Title")).toHaveValue(TITLE);
});

for (const [what, id, reads] of [
  ["an unknown id", randomUUID(), 1],
  ["an id that is not a UUID", "nothing", 0],
] as const) {
  test(`16: ${what} is not found, with a way back`, async ({ page }) => {
    await start(page);

    await page.goto(`/events/${id}?from=calendar&week=2027-01-04`);

    await expect(heading(page, "Event not found")).toBeVisible();
    await expect(save(page)).toHaveCount(0);
    expect(
      (await received(page.request)).filter((one) =>
        one.path.startsWith("/api/v1/items/"),
      ),
    ).toHaveLength(reads);
    await page.getByRole("link", { name: "Back to Calendar" }).click();
    await expect(page).toHaveURL("/calendar?week=2027-01-04");
  });
}

test("17: a description shows exactly as typed", async ({ page, request }) => {
  const typed = "First line\n\n  <b>not bold</b> & café 🎓\nLast line";
  await has(request, { description: null, location: null });
  await start(page);
  await open(page);

  await field(page, "Description").fill(typed);
  await save(page).click();
  await card(page).click();

  await expect(field(page, "Description")).toHaveValue(typed);
  expect((await theItem(request))!.description).toBe(typed);
});

test("17: Add event takes a description and a location", async ({
  page,
  request,
}) => {
  await start(page);
  await page.getByRole("link", { name: "Add", exact: true }).click();
  await field(page, "Title").fill(TITLE);
  await field(page, "Start time").fill("09:00");
  await field(page, "Location").fill("Room <12>");
  await field(page, "Description").fill("One\nTwo");

  await save(page).click();

  await expect(card(page).getByText("Room <12>")).toBeVisible();
  expect(await theItem(request)).toMatchObject({
    location: "Room <12>",
    description: "One\nTwo",
  });
});

test("an event's zone that the browser does not list is offered and kept", async ({
  page,
  request,
}) => {
  await has(request, { zone: "Etc/UTC" });
  await start(page);
  await page.goto(`/events/${(await theItem(request))!.id}`);
  await expect(zone(page)).toHaveValue("Etc/UTC");

  await field(page, "Start time").fill("10:00");
  await save(page).click();

  await expect(page).toHaveURL("/");
  expect((await bodies(page))[0]).toMatchObject({ timezone: "Etc/UTC" });
});

// Presses Tab until the element has focus, checking each stop on the way.
async function tabTo(page: Page, key: string, target: Locator) {
  for (let presses = 0; presses < 60; presses++) {
    await page.keyboard.press(key);
    if (await target.evaluate((el) => el === document.activeElement)) return;
  }
  throw new Error("Tab never reached the element");
}

test.describe("18: with a keyboard only, 375 pixels wide", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("18: changes, undoes and deletes", async ({
    page,
    request,
    browserName,
  }) => {
    const tab = tabKey(browserName);
    await has(request);
    await start(page);
    await tabTo(page, tab, card(page));
    await page.keyboard.press("Enter");
    await expect(save(page)).toBeVisible();

    // Cases 2 and 3.
    await tabTo(page, tab, field(page, "Start time"));
    await page.keyboard.type("10");
    await expect(field(page, "Start time")).toHaveValue("10:00");
    await tabTo(page, tab, save(page));
    await page.keyboard.press("Enter");
    await expect(card(page)).toHaveAccessibleName(/10:00–12:00/);
    await expect(page.getByText(CHANGED)).toBeVisible();
    expect(await fitsAcross(page)).toBe(true);
    await tabTo(page, tab, undo(page));
    await expect(undo(page)).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Enter");
    await expect(page.getByText("Undone.")).toBeVisible();
    // The button has gone, and focus stayed with the message.
    await expect(page.locator(":focus")).toContainText("Undone.");
    await expect(card(page)).toHaveAccessibleName(/09:00–11:00/);

    // Case 7.
    await tabTo(page, tab, card(page));
    await page.keyboard.press("Enter");
    await expect(save(page)).toBeVisible();
    await tabTo(page, tab, remove(page));
    await page.keyboard.press("Enter");
    await expect(page.getByText(DELETED)).toBeVisible();
    await tabTo(page, tab, undo(page));
    await page.keyboard.press("Enter");
    await expect(card(page)).toBeVisible();
    expect(await fitsAcross(page)).toBe(true);
  });

  for (const choice of ["Save my changes", "Use the saved version"]) {
    test(`18: chooses ${choice} after a 412`, async ({
      page,
      request,
      browserName,
    }) => {
      const tab = tabKey(browserName);
      await has(request);
      await start(page);
      await tabTo(page, tab, card(page));
      await page.keyboard.press("Enter");
      await expect(save(page)).toBeVisible();
      await changedElsewhere(request, { title: "Java tutorial" });
      await tabTo(page, tab, field(page, "Title"));
      // Tab selects it all. This puts the caret after it.
      await page.keyboard.press("ArrowRight");
      await page.keyboard.type(" 2");
      await page.keyboard.press("Enter");
      await expect(changedPanel(page)).toBeFocused();
      expect(await fitsAcross(page)).toBe(true);

      await tabTo(page, tab, button(page, choice));
      await page.keyboard.press("Enter");

      if (choice === "Save my changes") {
        await expect(card(page, `${TITLE} 2`)).toBeVisible();
      } else {
        await expect(field(page, "Title")).toBeFocused();
        await expect(field(page, "Title")).toHaveValue("Java tutorial");
      }
    });
  }
});
