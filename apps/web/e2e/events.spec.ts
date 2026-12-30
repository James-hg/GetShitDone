// CAL-01W acceptance cases 1 to 13, numbered as in the ticket.
import { expect, type Locator, type Page, test } from "@playwright/test";
import { fillLogin, signIn } from "./sign-in";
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

test.beforeEach(async ({ request }) => {
  await resetStub(request);
});

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const TITLE = "Java lecture";
const SAVED = "Java lecture was saved.";

const heading = (page: Page, name: string) =>
  page.getByRole("heading", { name });
const navLink = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Main" }).getByRole("link", { name });
const addLink = (page: Page) => page.getByRole("link", { name: "Add event" });
const title = (page: Page) => page.getByLabel("Title");
const startDate = (page: Page) => page.getByLabel("Start date");
const startTime = (page: Page) => page.getByLabel("Start time");
const endDate = (page: Page) => page.getByLabel("End date");
const endTime = (page: Page) => page.getByLabel("End time");
const zone = (page: Page) => page.getByRole("combobox", { name: "Time zone" });
const category = (page: Page) =>
  page.getByRole("combobox", { name: "Category" });
const save = (page: Page) =>
  page.getByRole("button", { name: "Save", exact: true });
const status = (page: Page) => page.getByRole("main").getByRole("status");
const alert = (page: Page) => page.getByRole("main").getByRole("alert");

async function expectTimes(page: Page, start: string, end: string) {
  const [fromDate, fromTime] = start.split(" ");
  const [toDate, toTime] = end.split(" ");
  await expect(startDate(page)).toHaveValue(fromDate!);
  await expect(startTime(page)).toHaveValue(fromTime!);
  await expect(endDate(page)).toHaveValue(toDate!);
  await expect(endTime(page)).toHaveValue(toTime!);
}

// Opens the form the way a person does, so that nothing reloads.
async function openForm(page: Page, from: "Today" | "Calendar" = "Today") {
  if (from === "Calendar") await navLink(page, "Calendar").click();
  await addLink(page).click();
  await expect(save(page)).toBeVisible();
}

async function fillEvent(page: Page, name = TITLE) {
  await title(page).fill(name);
  await startDate(page).fill("2027-01-04");
  await startTime(page).fill("09:00");
  await endTime(page).fill("11:00");
}

async function saves(page: Page) {
  const all = await received(page.request);
  return all.filter((one) => one.path === "/api/v1/items");
}

const bodies = async (page: Page) =>
  (await saves(page)).map((one) => JSON.parse(one.body) as object);

// Everywhere a title must never be written.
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

const origins = [
  { from: "Today", to: "/", before: "/" },
  {
    from: "Calendar",
    to: "/calendar?week=2027-01-04",
    before: "/calendar",
  },
] as const;

for (const { from, to, before } of origins) {
  test(`1: adds an event from ${from} and goes back there`, async ({
    page,
  }) => {
    await signIn(page);
    await openForm(page, from);
    await expect(page).toHaveURL(`/events/new?from=${from.toLowerCase()}`);
    await expect(page).toHaveTitle("Add event · GetShitDone");

    await fillEvent(page);
    await category(page).selectOption({ label: "School" });
    await save(page).click();

    await expect(page).toHaveURL(to);
    await expect(heading(page, from)).toBeVisible();
    await expect(status(page)).toHaveText(SAVED);
    const [sent, ...more] = await saves(page);
    expect(more).toEqual([]);
    expect(sent!.method).toBe("POST");
    expect(sent!.headers["content-type"]).toBe("application/json");
    expect(sent!.headers["idempotency-key"]).toMatch(UUID);
    expect(sent!.headers["x-xsrf-token"]).toBeTruthy();
    const { categories, items } = await stored(page.request);
    expect(JSON.parse(sent!.body)).toEqual({
      type: "EVENT",
      title: TITLE,
      timezone: "America/Vancouver",
      startLocal: "2027-01-04T09:00",
      endLocal: "2027-01-04T11:00",
      categoryId: categories.find((one) => one.name === "School")!.id,
    });
    expect(items).toHaveLength(1);
    expect(await written(page)).not.toContain("Java");

    // The form is no longer behind, to be saved a second time.
    await page.goBack();
    await expect(heading(page, from)).toBeVisible();
    await expect(page).toHaveURL(before);
  });
}

test("1: the message is said once, and no category is sent as null", async ({
  page,
}) => {
  await signIn(page);
  await openForm(page);
  await fillEvent(page);
  await save(page).click();
  await expect(status(page)).toHaveText(SAVED);
  expect((await bodies(page))[0]).toMatchObject({ categoryId: null });

  await navLink(page, "Calendar").click();
  await expect(heading(page, "Calendar")).toBeVisible();
  await expect(status(page)).toHaveText("");
  await navLink(page, "Today").click();
  await expect(heading(page, "Today")).toBeVisible();
  await expect(status(page)).toHaveText("");
});

test("needs a login, and comes back to the form", async ({ page }) => {
  await page.goto("/events/new?from=calendar");

  await expect(page).toHaveURL("/login?next=%2Fevents%2Fnew%3Ffrom%3Dcalendar");
  await fillLogin(page);
  await expect(save(page)).toBeVisible();
});

const openings = [
  {
    what: "in the morning",
    now: "2027-01-04T08:15:00-05:00",
    address: "",
    start: "2027-01-04 09:00",
    end: "2027-01-04 10:00",
  },
  {
    what: "near midnight",
    now: "2027-01-04T22:30:00-05:00",
    address: "",
    start: "2027-01-04 23:00",
    end: "2027-01-05 00:00",
  },
  {
    what: "in the last hour of the day",
    now: "2027-01-04T23:30:00-05:00",
    address: "",
    start: "2027-01-05 00:00",
    end: "2027-01-05 01:00",
  },
  {
    what: "for a date in the address",
    now: "2027-01-01T08:15:00-05:00",
    address: "?date=2027-01-04",
    start: "2027-01-04 09:00",
    end: "2027-01-04 10:00",
  },
  {
    what: "for a date in the address in the last hour of the day",
    now: "2027-01-01T23:30:00-05:00",
    address: "?date=2027-01-04",
    start: "2027-01-04 00:00",
    end: "2027-01-04 01:00",
  },
  {
    what: "for a date that does not exist",
    now: "2027-01-01T08:15:00-05:00",
    address: "?date=2027-02-30",
    start: "2027-01-01 09:00",
    end: "2027-01-01 10:00",
  },
];

test.describe("2: how the form starts", () => {
  // The offsets above are this zone's. It is not the account's.
  test.use({ timezoneId: "America/Toronto" });

  for (const { what, now, address, start, end } of openings) {
    test(`2: the form starts as the ticket says ${what}`, async ({ page }) => {
      await signIn(page);
      await page.clock.setFixedTime(now);
      await page.goto(`/events/new${address}`);

      await expectTimes(page, start, end);
      await expect(title(page)).toHaveValue("");
      await expect(zone(page)).toHaveValue("America/Vancouver");
      await expect(category(page)).toHaveValue("");
      await expect(category(page).locator("option")).toHaveText([
        "None",
        "Health",
        "Personal",
        "School",
        "Work",
      ]);
    });
  }
});

test("3: the end keeps the length when the start moves", async ({ page }) => {
  await signIn(page);
  await openForm(page);
  await fillEvent(page);
  await expectTimes(page, "2027-01-04 09:00", "2027-01-04 11:00");

  await startDate(page).fill("2027-01-31");
  await startTime(page).fill("23:00");

  await expectTimes(page, "2027-01-31 23:00", "2027-02-01 01:00");
});

test("3: an end that is not after the start stays where it was put", async ({
  page,
}) => {
  await signIn(page);
  await openForm(page);
  await fillEvent(page);
  await endTime(page).fill("08:00");

  await startTime(page).fill("10:00");
  await expectTimes(page, "2027-01-04 10:00", "2027-01-04 08:00");

  // Back before the end, the event has a length again, which is then kept.
  await startTime(page).fill("06:00");
  await title(page).focus();
  await startTime(page).fill("13:00");
  await expectTimes(page, "2027-01-04 13:00", "2027-01-04 15:00");
});

test("4: shows each refusal beside its field and keeps what was typed", async ({
  page,
  request,
}) => {
  await signIn(page);
  await openForm(page);
  await fillEvent(page, "   ");
  await endTime(page).fill("08:00");
  await category(page).selectOption({ label: "School" });
  const chosen = await category(page).inputValue();
  // Deleted elsewhere, after the form was opened.
  const { categories } = await stored(request);
  await stubHas(request, {
    categories: categories.filter((one) => one.name !== "School"),
  });

  await save(page).click();

  await expect(title(page)).toHaveAccessibleDescription("Enter a title");
  for (const input of [endDate(page), endTime(page)]) {
    await expect(input).toHaveAccessibleDescription(
      "Choose an end after the start",
    );
    await expect(input).toHaveAttribute("aria-invalid", "true");
  }
  await expect(category(page)).toHaveAccessibleDescription(
    "Choose a category from the list",
  );
  await expect(startDate(page)).not.toHaveAttribute("aria-invalid");
  await expect(title(page)).toBeFocused();
  await expect(title(page)).toHaveValue("   ");
  await expectTimes(page, "2027-01-04 09:00", "2027-01-04 08:00");
  await expect(category(page)).toHaveValue(chosen);
  expect((await stored(request)).items).toEqual([]);

  // Put right, the same key still saves.
  await title(page).fill(TITLE);
  await endTime(page).fill("10:00");
  await category(page).selectOption("");
  await save(page).click();

  await expect(status(page)).toHaveText(SAVED);
  const keys = (await saves(page)).map((one) => one.headers["idempotency-key"]);
  expect(keys).toEqual([keys[0], keys[0]]);
});

test("4: focus goes to the first field refused", async ({ page }) => {
  await signIn(page);
  await openForm(page);
  await fillEvent(page);
  await endTime(page).fill("08:00");

  await save(page).click();

  await expect(endDate(page)).toBeFocused();
  await expect(title(page)).toHaveValue(TITLE);
});

test("5: a suggested time for the start fills it in", async ({ page }) => {
  await signIn(page);
  await openForm(page);
  await title(page).fill(TITLE);
  await zone(page).selectOption("America/Toronto");
  await startDate(page).fill("2027-03-14");
  await startTime(page).fill("02:30");

  await save(page).click();

  await expect(startTime(page)).toHaveAccessibleDescription(
    "The clocks skip this time",
  );
  await expect(startDate(page)).toBeFocused();
  await page.getByRole("button", { name: "Start at 03:30" }).click();
  // The length is kept, as for any new start.
  await expectTimes(page, "2027-03-14 03:30", "2027-03-14 04:30");
  await expect(startTime(page)).toBeFocused();
  await expect(startTime(page)).not.toHaveAttribute("aria-invalid");
  await expect(page.getByText("The clocks skip this time")).toHaveCount(0);

  await save(page).click();

  await expect(status(page)).toHaveText(SAVED);
  expect((await bodies(page))[1]).toMatchObject({
    timezone: "America/Toronto",
    startLocal: "2027-03-14T03:30",
    endLocal: "2027-03-14T04:30",
  });
});

test("5: a suggested time for the end fills it in", async ({ page }) => {
  await signIn(page);
  await openForm(page);
  await title(page).fill(TITLE);
  await zone(page).selectOption("America/Toronto");
  await startDate(page).fill("2027-03-14");
  await startTime(page).fill("01:30");
  await expect(endTime(page)).toHaveValue("02:30");

  await save(page).click();
  await page.getByRole("button", { name: "End at 03:30" }).click();
  await expectTimes(page, "2027-03-14 01:30", "2027-03-14 03:30");
  await save(page).click();

  await expect(status(page)).toHaveText(SAVED);
});

// The request reaches the API and is saved, and the answer never arrives.
const losses = [
  {
    how: "the connection drops",
    async lose(page: Page) {
      await page.route(
        "**/api/v1/items",
        async (route) => {
          await route.fetch();
          await route.abort("connectionfailed");
        },
        { times: 1 },
      );
    },
    async restore() {},
  },
  {
    how: "the forwarding fails",
    lose: (page: Page) => stubWill(page.request, { items: "loseAnswer" }),
    restore: (page: Page) => stubWill(page.request, { items: "ok" }),
  },
];

for (const { how, lose, restore } of losses) {
  async function saveAndLoseTheAnswer(page: Page) {
    await signIn(page);
    await openForm(page);
    await fillEvent(page);
    await lose(page);
    await save(page).click();
    await expect(alert(page)).toContainText("Something went wrong.");
    await expect(title(page)).toHaveValue(TITLE);
    expect((await stored(page.request)).items).toHaveLength(1);
    await restore(page);
  }

  test(`6: saving again after ${how} saves one event`, async ({ page }) => {
    await saveAndLoseTheAnswer(page);

    await save(page).click();

    await expect(page).toHaveURL("/");
    await expect(status(page)).toHaveText(SAVED);
    const [first, second] = await saves(page);
    expect(second!.headers["idempotency-key"]).toBe(
      first!.headers["idempotency-key"],
    );
    expect(second!.body).toBe(first!.body);
    expect((await stored(page.request)).items).toHaveLength(1);
  });

  test(`7: after ${how}, a changed title says already saved`, async ({
    page,
  }) => {
    await saveAndLoseTheAnswer(page);

    await title(page).fill("Java lab");
    // The link is to the first attempt's week, not to where the form is now.
    await startDate(page).fill("2027-02-10");
    await save(page).click();

    await expect(alert(page)).toContainText(
      "An earlier version of this event was already saved.",
    );
    const link = alert(page).getByRole("link");
    await expect(link).toHaveAttribute("href", "/calendar?week=2027-01-04");
    await expect(title(page)).toHaveValue("Java lab");
    await expect(page.getByRole("main").getByRole("button")).toHaveText("Save");

    // Saving again says the same, with the same key.
    await save(page).click();
    await expect.poll(async () => (await saves(page)).length).toBe(3);
    await expect(link).toHaveAttribute("href", "/calendar?week=2027-01-04");
    const keys = (await saves(page)).map(
      (one) => one.headers["idempotency-key"],
    );
    expect(new Set(keys).size).toBe(1);
    expect((await stored(page.request)).items).toHaveLength(1);

    await link.click();
    await expect(page).toHaveURL("/calendar?week=2027-01-04");
    await expect(heading(page, "Calendar")).toBeVisible();
  });
}

test("8: pressing Save twice sends one request", async ({ page, request }) => {
  await signIn(page);
  await openForm(page);
  await fillEvent(page);
  await stubWill(request, { items: "hold" });

  await save(page).dblclick();
  // Playwright will not click an aria-disabled button unless forced.
  await page.getByRole("button", { name: "Saving…" }).click({ force: true });
  await title(page).press("Enter");

  await expect.poll(async () => (await saves(page)).length).toBeGreaterThan(0);
  await releaseHeld(request);
  await expect(status(page)).toHaveText(SAVED);
  expect(await saves(page)).toHaveLength(1);
  expect((await stored(request)).items).toHaveLength(1);
});

test("9: an ended session leads to login and back to an empty form", async ({
  page,
  request,
}) => {
  await signIn(page);
  await openForm(page, "Calendar");
  await fillEvent(page);
  await endSessions(request);

  await save(page).click();

  await expect(page).toHaveURL("/login?next=%2Fevents%2Fnew%3Ffrom%3Dcalendar");
  await fillLogin(page);
  await expect(page).toHaveURL("/events/new?from=calendar");
  await expect(save(page)).toBeVisible();
  await expect(title(page)).toHaveValue("");
  expect(await written(page)).not.toContain("Java");
  expect((await stored(request)).items).toEqual([]);
});

for (const what of ["preferences", "categories"]) {
  for (const way of ["no connection", "a server error"]) {
    test(`10: offers a retry when ${what} meet ${way}`, async ({ page }) => {
      await signIn(page);
      const address = `**/api/v1/${what}`;
      await page.route(address, (route) =>
        way === "no connection"
          ? route.abort()
          : route.fulfill({ status: 500, body: "Internal Server Error" }),
      );
      await addLink(page).click();

      await expect(alert(page)).toContainText("Something went wrong.");
      await expect(save(page)).toHaveCount(0);
      await expect(title(page)).toHaveCount(0);

      await page.unroute(address);
      await page.getByRole("button", { name: "Try again" }).click();
      await expect(save(page)).toBeVisible();
      await expect(heading(page, "Add event")).toBeFocused();
      await expect(alert(page)).toHaveCount(0);
    });
  }
}

test.describe("11: a device in Toronto with an account in Vancouver", () => {
  test.use({ timezoneId: "America/Toronto" });

  test("sends what was chosen, without converting", async ({ page }) => {
    await signIn(page);
    // 01:30 in Toronto, and still the evening before in Vancouver.
    await page.clock.setFixedTime("2027-01-04T01:30:00-05:00");
    await openForm(page);
    // The date is the one on this device.
    await expectTimes(page, "2027-01-04 02:00", "2027-01-04 03:00");
    await expect(zone(page)).toHaveValue("America/Vancouver");

    await title(page).fill(TITLE);
    await startTime(page).fill("09:00");
    await save(page).click();

    await expect(status(page)).toHaveText(SAVED);
    expect((await bodies(page))[0]).toMatchObject({
      timezone: "America/Vancouver",
      startLocal: "2027-01-04T09:00",
      endLocal: "2027-01-04T10:00",
    });
  });

  test("keeps the length across this device's clock change", async ({
    page,
  }) => {
    await signIn(page);
    await openForm(page);
    await startDate(page).fill("2027-03-14");

    await startTime(page).fill("01:30");

    // 02:30 does not exist in Toronto. The account's zone is not Toronto.
    await expectTimes(page, "2027-03-14 01:30", "2027-03-14 02:30");
  });
});

// Focus is on this element, and shows.
async function expectFocus(target: Locator) {
  await expect(target).toBeFocused();
  expect(
    await target.evaluate((element) => element.matches(":focus-visible")),
    "focus is visible",
  ).toBe(true);
}

// Presses Tab until the element has focus.
async function tabTo(page: Page, key: string, target: Locator) {
  for (let presses = 0; presses < 40; presses++) {
    await page.keyboard.press(key);
    if (await target.evaluate((el) => el === document.activeElement)) return;
  }
  throw new Error("Tab never reached the element");
}

test.describe("12: with a keyboard only", () => {
  test.use({ timezoneId: "America/Toronto" });

  for (const { from, to } of origins) {
    test(`12: adds an event from ${from}`, async ({ page, browserName }) => {
      const tab = tabKey(browserName);
      await page.clock.setFixedTime("2027-01-04T08:15:00-05:00");
      await signIn(page);
      if (from === "Calendar") {
        await navLink(page, "Calendar").focus();
        await page.keyboard.press("Enter");
        await expect(heading(page, "Calendar")).toBeVisible();
      }

      await tabTo(page, tab, addLink(page));
      await expectFocus(addLink(page));
      await page.keyboard.press("Enter");
      await expect(save(page)).toBeVisible();

      await tabTo(page, tab, title(page));
      await page.keyboard.type(TITLE);
      // Changed in the browser's own fields. Which part of a date comes first
      // depends on the machine, so go up and back, and then set the hour.
      await tabTo(page, tab, startDate(page));
      await page.keyboard.press("ArrowUp");
      await expect(startDate(page)).not.toHaveValue("2027-01-04");
      const later = await startDate(page).inputValue();
      await expect(endDate(page)).toHaveValue(later);
      await page.keyboard.press("ArrowDown");
      await expect(startDate(page)).toHaveValue("2027-01-04");
      await expect(endDate(page)).toHaveValue("2027-01-04");
      await tabTo(page, tab, startTime(page));
      await page.keyboard.type("10");
      await expect(startTime(page)).toHaveValue("10:00");
      await expect(endTime(page)).toHaveValue("11:00");
      await tabTo(page, tab, category(page));
      await page.keyboard.type("School");
      await expect(category(page).locator("option:checked")).toHaveText(
        "School",
      );
      await tabTo(page, tab, save(page));
      await expectFocus(save(page));
      await page.keyboard.press("Enter");

      await expect(page).toHaveURL(to);
      await expect(status(page)).toHaveText(SAVED);
      const { categories } = await stored(page.request);
      expect((await bodies(page))[0]).toMatchObject({
        title: TITLE,
        startLocal: "2027-01-04T10:00",
        endLocal: "2027-01-04T11:00",
        categoryId: categories.find((one) => one.name === "School")!.id,
      });
    });
  }
});

// Notes, in every page loaded from now on, whether the title was ever on
// screen, however briefly.
const watchForTitle = (page: Page) =>
  page.context().addInitScript(() => {
    new MutationObserver(() => {
      const inputs = [...document.querySelectorAll("input")];
      const shown = [
        document.body?.textContent ?? "",
        ...inputs.map((input) => input.value),
      ].some((text) => text.includes("Java"));
      if (shown) sessionStorage.setItem("title-was-shown", "yes");
    }).observe(document, { childList: true, subtree: true });
  });

test("13: after logging out, Back shows no title", async ({ page }) => {
  await signIn(page);
  await openForm(page);
  await fillEvent(page);
  await save(page).click();
  await expect(status(page)).toHaveText(SAVED);
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(heading(page, "Log in")).toBeVisible();
  await watchForTitle(page);

  await page.goBack();

  await expect(heading(page, "Log in")).toBeVisible();
  await expect(page.getByText("Java")).toHaveCount(0);
  expect(
    await page.evaluate(() => sessionStorage.getItem("title-was-shown")),
  ).toBeNull();
});

// Playwright turns off the back/forward cache, so its events are raised by hand.
const raise = (page: Page, name: "pagehide" | "pageshow") =>
  page.evaluate((type) => {
    window.dispatchEvent(new PageTransitionEvent(type, { persisted: true }));
  }, name);

test("13: a page brought back shows no saved title", async ({
  page,
  request,
}) => {
  await signIn(page);
  await openForm(page);
  await fillEvent(page);
  await save(page).click();
  await expect(status(page)).toHaveText(SAVED);
  await endSessions(request);
  await stubWill(request, { me: "hold" });
  const checks = async () =>
    (await received(request)).filter((one) => one.path === "/api/v1/me").length;
  const before = await checks();

  await raise(page, "pagehide");
  await expect(page.getByText("Java")).toHaveCount(0);
  await raise(page, "pageshow");

  await expect(page.getByText("Java")).toHaveCount(0);
  // Only a check that has arrived can be released.
  await expect.poll(checks).toBeGreaterThan(before);
  await releaseHeld(request);
  await expect(page).toHaveURL(/\/login/);
});

test("13: a saved title is not said again on a page brought back", async ({
  page,
}) => {
  await signIn(page);
  await openForm(page);
  await fillEvent(page);
  await save(page).click();
  await expect(status(page)).toHaveText(SAVED);

  await raise(page, "pagehide");
  await raise(page, "pageshow");

  // Still logged in, so Today is back, with nothing left to say.
  await expect(addLink(page)).toBeVisible();
  await expect(status(page)).toHaveText("");
  // Longer than the message takes to appear.
  await page.waitForTimeout(500);
  // Today itself may list the event, so only the message is looked for.
  await expect(page.getByText(SAVED)).toHaveCount(0);
});

test("13: a form brought back no longer holds the title", async ({ page }) => {
  await signIn(page);
  await openForm(page);
  await fillEvent(page);

  await raise(page, "pagehide");
  await expect(title(page)).toHaveCount(0);
  await raise(page, "pageshow");

  await expect(save(page)).toBeVisible();
  await expect(title(page)).toHaveValue("");
});

test("says after 5 seconds that a save is waiting on the server", async ({
  page,
  request,
}) => {
  await signIn(page);
  await openForm(page);
  await fillEvent(page);
  await stubWill(request, { items: "hold" });

  await save(page).click();

  await expect(status(page)).toHaveText(
    "The server is starting up. This can take a minute.",
    { timeout: 10_000 },
  );
  await releaseHeld(request);
  await expect(status(page)).toHaveText(SAVED);
});
