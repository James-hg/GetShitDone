// PREF-01W acceptance cases 2 to 12, numbered as in the ticket. Case 1 is in
// register.spec.ts.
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

const zoneSection = (page: Page) =>
  page.getByRole("region", { name: "Time zone" });
const zone = (page: Page) => page.getByRole("combobox", { name: "Time zone" });
const saveZone = (page: Page) =>
  page.getByRole("button", { name: "Save time zone" });
const categorySection = (page: Page) =>
  page.getByRole("region", { name: "Categories" });
const rows = (page: Page) => categorySection(page).getByRole("listitem");
const names = (page: Page) => rows(page).locator("strong");
const addForm = (page: Page) =>
  page.getByRole("form", { name: "Add a category" });
const editForm = (page: Page, name: string) =>
  page.getByRole("form", { name: `Edit ${name}` });
const nameField = (form: Locator) => form.getByLabel("Name");
const workload = (form: Locator) => form.getByLabel("Counts toward workload");
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const loginHeading = (page: Page) =>
  page.getByRole("heading", { name: "Log in" });

const ALL = ["Health", "Personal", "School", "Work"];

// Signs in and opens Settings through the navigation, so nothing reloads.
async function openSettings(page: Page) {
  await signIn(page);
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(zone(page)).toBeVisible();
  await expect(names(page)).not.toHaveCount(0);
}

async function changes(page: Page) {
  const all = await received(page.request);
  return all
    .filter((one) => /preferences|categories/.test(one.path))
    .filter((one) => one.method !== "GET");
}

async function add(page: Page, name: string) {
  await nameField(addForm(page)).fill(name);
  await button(page, "Add category").click();
}

test("2: a saved time zone is still selected after a reload", async ({
  page,
}) => {
  await openSettings(page);
  await expect(zone(page)).toHaveValue("America/Vancouver");

  await zone(page).selectOption("Europe/Paris");
  await saveZone(page).click();
  await expect(zoneSection(page).getByRole("status")).toHaveText(
    "Time zone saved.",
  );
  expect((await stored(page.request)).timezone).toBe("Europe/Paris");
  await page.reload();

  await expect(zone(page)).toHaveValue("Europe/Paris");
});

test("3: a zone this browser may not list stays selected and unchanged", async ({
  page,
  request,
}) => {
  await stubHas(request, { timezone: "Asia/Kolkata" });
  await openSettings(page);

  await expect(zone(page)).toHaveValue("Asia/Kolkata");
  await expect(zone(page).locator("option:checked")).toHaveText("Asia/Kolkata");
  await saveZone(page).click();

  await expect.poll(async () => (await changes(page)).length).toBe(1);
  expect(JSON.parse((await changes(page))[0]?.body ?? "")).toEqual({
    timezone: "Asia/Kolkata",
  });
  await expect(saveZone(page)).toBeVisible();
  await page.reload();
  await expect(zone(page)).toHaveValue("Asia/Kolkata");
});

test("4: shows every category with its color and workload setting", async ({
  page,
}) => {
  await openSettings(page);

  await expect(names(page)).toHaveText(ALL);
  const expected = [
    ["#15803d", "Does not count toward workload"],
    ["#7c3aed", "Does not count toward workload"],
    ["#2563eb", "Counts toward workload"],
    ["#b45309", "Counts toward workload"],
  ];
  for (const [index, [color, setting]] of expected.entries()) {
    await expect(rows(page).nth(index)).toContainText(color!);
    await expect(rows(page).nth(index)).toContainText(setting!);
  }
});

test("5: adds, edits and deletes without a reload", async ({ page }) => {
  await openSettings(page);
  await page.evaluate(() => Object.assign(window, { notReloaded: true }));

  await nameField(addForm(page)).fill("Gym");
  await addForm(page).getByLabel("Color").fill("#AA0000");
  await workload(addForm(page)).check();
  await button(page, "Add category").click();

  await expect(names(page)).toHaveText(["Gym", ...ALL]);
  const gym = rows(page).filter({ hasText: "Gym" });
  await expect(gym).toContainText("#aa0000");
  await expect(gym).toContainText("Counts toward workload");
  // The form is ready for another, with focus on its name.
  await expect(nameField(addForm(page))).toHaveValue("");
  await expect(workload(addForm(page))).not.toBeChecked();
  await expect(nameField(addForm(page))).toBeFocused();

  await button(page, "Edit Gym").click();
  const editing = editForm(page, "Gym");
  await expect(nameField(editing)).toBeFocused();
  await expect(nameField(editing)).toHaveValue("Gym");
  await expect(editing.getByLabel("Color")).toHaveValue("#aa0000");
  await expect(workload(editing)).toBeChecked();
  await nameField(editing).fill("Zumba");
  await editing.getByLabel("Color").fill("#00aa00");
  await workload(editing).uncheck();
  await editing.getByRole("button", { name: "Save" }).click();

  // Sorted to its new place.
  await expect(names(page)).toHaveText([...ALL, "Zumba"]);
  const zumba = rows(page).filter({ hasText: "Zumba" });
  await expect(zumba).toContainText("#00aa00");
  await expect(zumba).toContainText("Does not count toward workload");
  await expect(button(page, "Edit Zumba")).toBeFocused();

  await button(page, "Delete Zumba").click();
  const asked = page.getByRole("group", { name: "Delete “Zumba”?" });
  await expect(asked).toBeVisible();
  await expect(button(page, "Cancel")).toBeFocused();
  await expect(names(page)).toHaveText([...ALL, "Zumba"]);
  await button(page, "Yes, delete").click();

  await expect(names(page)).toHaveText(ALL);
  // It was last, so focus goes to the one before.
  await expect(button(page, "Edit Work")).toBeFocused();
  expect(
    await page.evaluate(() => "notReloaded" in window),
    "the page was not reloaded",
  ).toBe(true);
});

test("5: cancelling changes nothing and keeps focus", async ({ page }) => {
  await openSettings(page);

  await button(page, "Edit School").click();
  await nameField(editForm(page, "School")).fill("Changed");
  await button(page, "Cancel").click();
  await expect(button(page, "Edit School")).toBeFocused();

  await button(page, "Delete School").click();
  await button(page, "Cancel").click();
  await expect(button(page, "Delete School")).toBeFocused();

  await expect(names(page)).toHaveText(ALL);
  expect(await changes(page)).toEqual([]);
});

test("5: focus moves to the next category, or to the add form", async ({
  page,
}) => {
  await openSettings(page);

  for (const [name, next] of [
    ["Health", "Edit Personal"],
    ["Personal", "Edit School"],
    ["School", "Edit Work"],
  ]) {
    await button(page, `Delete ${name}`).click();
    await button(page, "Yes, delete").click();
    await expect(button(page, next!)).toBeFocused();
  }
  await button(page, "Delete Work").click();
  await button(page, "Yes, delete").click();

  await expect(nameField(addForm(page))).toBeFocused();
  await expect(page.getByText("You have no categories.")).toBeVisible();
});

test("6: a used name is refused beside the name, keeping what was typed", async ({
  page,
}) => {
  await openSettings(page);
  await workload(addForm(page)).check();
  await add(page, "school");

  const name = nameField(addForm(page));
  await expect(name).toHaveAccessibleDescription(
    "You already have a category with this name",
  );
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(name).toHaveValue("school");
  await expect(workload(addForm(page))).toBeChecked();
  await expect(name).toBeFocused();
  await expect(names(page)).toHaveText(ALL);

  // The same when editing another one.
  await button(page, "Edit Work").click();
  await nameField(editForm(page, "Work")).fill("SCHOOL");
  await editForm(page, "Work").getByRole("button", { name: "Save" }).click();
  await expect(nameField(editForm(page, "Work"))).toHaveAccessibleDescription(
    "You already have a category with this name",
  );
  await expect(nameField(editForm(page, "Work"))).toHaveValue("SCHOOL");
});

test("7: a failed read shows an error and can be tried again", async ({
  page,
}) => {
  await signIn(page);
  const data = /\/api\/v1\/(preferences|categories)/;
  await page.route(data, (route) => route.abort());
  await page.getByRole("link", { name: "Settings" }).click();

  for (const section of [zoneSection(page), categorySection(page)]) {
    await expect(section.getByRole("alert")).toContainText(
      "Something went wrong.",
    );
  }
  await page.unroute(data);
  await zoneSection(page).getByRole("button", { name: "Try again" }).click();
  await expect(zone(page)).toHaveValue("America/Vancouver");
  await expect(page.getByRole("heading", { name: "Time zone" })).toBeFocused();

  await categorySection(page)
    .getByRole("button", { name: "Try again" })
    .click();
  await expect(names(page)).toHaveText(ALL);
  await expect(page.getByRole("heading", { name: "Categories" })).toBeFocused();
});

test("7: opening with no connection offers a retry", async ({ page }) => {
  await signIn(page);
  await page.route("**/api/**", (route) => route.abort());
  await page.goto("/settings");

  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Could not reach the server.",
  );
  await page.unroute("**/api/**");
  await button(page, "Try again").click();
  await expect(names(page)).toHaveText(ALL);
});

for (const way of ["no connection", "a server error"]) {
  test(`7: a save that meets ${way} keeps what was typed`, async ({
    page,
    context,
  }) => {
    await openSettings(page);
    const broken = async (on: boolean) => {
      if (way === "no connection") await context.setOffline(on);
      else await stubWill(page.request, { writes: on ? "fails" : "ok" });
    };
    await broken(true);

    await zone(page).selectOption("Europe/Paris");
    await saveZone(page).click();
    await expect(zoneSection(page).getByRole("alert")).toContainText(
      "Something went wrong.",
    );
    await expect(zone(page)).toHaveValue("Europe/Paris");

    await add(page, "Gym");
    await expect(addForm(page).getByRole("alert")).toContainText(
      "Something went wrong.",
    );
    await expect(nameField(addForm(page))).toHaveValue("Gym");

    await button(page, "Edit Work").click();
    await nameField(editForm(page, "Work")).fill("Job");
    await button(page, "Save").click();
    await expect(editForm(page, "Work").getByRole("alert")).toContainText(
      "Something went wrong.",
    );
    await expect(nameField(editForm(page, "Work"))).toHaveValue("Job");

    await button(page, "Delete School").click();
    await button(page, "Yes, delete").click();
    const asked = page.getByRole("group", { name: "Delete “School”?" });
    await expect(asked.getByRole("alert")).toContainText(
      "Something went wrong.",
    );

    // The same buttons try again.
    await broken(false);
    await saveZone(page).click();
    await button(page, "Add category").click();
    await button(page, "Save").click();
    await button(page, "Yes, delete").click();

    await expect(names(page)).toHaveText(["Gym", "Health", "Job", "Personal"]);
    await expect(zoneSection(page).getByRole("alert")).toHaveCount(0);
    expect((await stored(page.request)).timezone).toBe("Europe/Paris");
  });
}

test("a category deleted elsewhere counts as deleted", async ({
  page,
  request,
}) => {
  await openSettings(page);
  const { categories } = await stored(request);
  await stubHas(request, {
    categories: categories.filter((one) => one.name !== "School"),
  });

  await button(page, "Delete School").click();
  await button(page, "Yes, delete").click();

  await expect(names(page)).toHaveText(["Health", "Personal", "Work"]);
  await expect(categorySection(page).getByRole("alert")).toHaveCount(0);
  await expect(button(page, "Edit Work")).toBeFocused();
});

test("editing a category deleted elsewhere says it no longer exists", async ({
  page,
  request,
}) => {
  await openSettings(page);
  await button(page, "Edit School").click();
  await nameField(editForm(page, "School")).fill("College");
  const { categories } = await stored(request);
  await stubHas(request, {
    categories: categories.filter((one) => one.name !== "School"),
  });

  await button(page, "Save").click();

  await expect(editForm(page, "School").getByRole("alert")).toHaveText(
    "This category no longer exists.",
  );
  await expect(nameField(editForm(page, "School"))).toHaveValue("College");
  await button(page, "Cancel").click();
  await expect(names(page)).toHaveText(["Health", "Personal", "Work"]);
  await expect(button(page, "Edit Work")).toBeFocused();
});

// Notes, in every page loaded from now on, whether a category name was ever on
// screen, however briefly.
const watchForNames = (page: Page) =>
  page.context().addInitScript(() => {
    new MutationObserver(() => {
      const shown = /School|Personal|Health/.test(
        document.body?.textContent ?? "",
      );
      if (shown) sessionStorage.setItem("name-was-shown", "yes");
    }).observe(document, { childList: true, subtree: true });
  });

test("8: after logging out, Back shows no category", async ({ page }) => {
  await openSettings(page);
  // Nothing was written where it would outlive the page.
  expect(
    await page.evaluate(async () => [
      localStorage.length,
      sessionStorage.length,
      (await indexedDB.databases()).length,
    ]),
  ).toEqual([0, 0, 0]);

  await button(page, "Log out").click();
  await expect(loginHeading(page)).toBeVisible();
  await watchForNames(page);
  await page.goBack();

  await expect(page).toHaveURL(/\/login\?next=/);
  await expect(loginHeading(page)).toBeVisible();
  expect(
    await page.evaluate(() => sessionStorage.getItem("name-was-shown")),
  ).toBeNull();
});

// Playwright turns off the back/forward cache, so its events are raised by hand.
for (const events of [["pagehide", "pageshow"], ["pageshow"]]) {
  test(`8: a page brought back by ${events.join(" and ")} shows no old name`, async ({
    page,
    request,
  }) => {
    await openSettings(page);
    await endSessions(request);
    await stubWill(request, { me: "hold" });

    for (const type of events) {
      await page.evaluate((name) => {
        window.dispatchEvent(
          new PageTransitionEvent(name, { persisted: true }),
        );
      }, type);
    }

    await expect(page.getByText("School")).toHaveCount(0);
    await releaseHeld(request);
    await expect(page).toHaveURL("/login?next=%2Fsettings");
    await expect(page.getByText("School")).toHaveCount(0);
  });
}

const saves = [
  {
    what: "the time zone",
    save: (page: Page) => saveZone(page).click(),
  },
  { what: "a new category", save: (page: Page) => add(page, "Gym") },
  {
    what: "a delete",
    async save(page: Page) {
      await button(page, "Delete Work").click();
      await button(page, "Yes, delete").click();
    },
  },
];

for (const { what, save } of saves) {
  test(`9: saving ${what} after the session ended leads to login and back`, async ({
    page,
    request,
  }) => {
    await openSettings(page);
    await endSessions(request);

    await save(page);

    await expect(page).toHaveURL("/login?next=%2Fsettings");
    await fillLogin(page);
    await expect(page).toHaveURL("/settings");
    await expect(names(page)).toHaveText(ALL);
  });
}

// Focus is on this element, and shows.
async function expectFocus(target: Locator) {
  await expect(target).toBeFocused();
  expect(
    await target.evaluate((element) => element.matches(":focus-visible")),
    "focus is visible",
  ).toBe(true);
}

// Presses Tab until the element has focus, checking each stop on the way.
async function tabTo(page: Page, key: string, target: Locator) {
  for (let presses = 0; presses < 40; presses++) {
    await page.keyboard.press(key);
    expect(
      await page.evaluate(() =>
        document.activeElement?.matches(":focus-visible"),
      ),
    ).toBe(true);
    if (await target.evaluate((el) => el === document.activeElement)) return;
  }
  throw new Error("Tab never reached the element");
}

test("10: the time zone and categories work with a keyboard only", async ({
  page,
  browserName,
}) => {
  const tab = tabKey(browserName);
  await signIn(page);
  await page.getByRole("link", { name: "Settings" }).focus();
  await page.keyboard.press("Enter");
  await expect(zone(page)).toBeVisible();
  await expect(names(page)).toHaveText(ALL);

  // Case 2.
  await tabTo(page, tab, zone(page));
  await page.keyboard.type("Europe/Paris");
  await expect(zone(page)).toHaveValue("Europe/Paris");
  await tabTo(page, tab, saveZone(page));
  await page.keyboard.press("Enter");
  await expect
    .poll(async () => (await stored(page.request)).timezone)
    .toBe("Europe/Paris");
  await expectFocus(saveZone(page));

  // Case 5: add.
  await tabTo(page, tab, nameField(addForm(page)));
  await page.keyboard.type("Gym");
  await tabTo(page, tab, workload(addForm(page)));
  await page.keyboard.press("Space");
  await tabTo(page, tab, button(page, "Add category"));
  await page.keyboard.press("Enter");
  await expect(names(page)).toHaveText(["Gym", ...ALL]);
  await expectFocus(nameField(addForm(page)));

  // Edit. Gym is first in the list, so go backwards to it.
  const back = `Shift+${tab}`;
  await tabTo(page, back, button(page, "Edit Gym"));
  await page.keyboard.press("Enter");
  await expectFocus(nameField(editForm(page, "Gym")));
  await page.keyboard.press("End");
  await page.keyboard.type("nastics");
  await page.keyboard.press("Enter");
  await expectFocus(button(page, "Edit Gymnastics"));

  // Cancel an edit, then cancel a delete.
  await page.keyboard.press("Enter");
  await tabTo(page, tab, button(page, "Cancel"));
  await page.keyboard.press("Enter");
  await expectFocus(button(page, "Edit Gymnastics"));
  await tabTo(page, tab, button(page, "Delete Gymnastics"));
  await page.keyboard.press("Enter");
  await expectFocus(button(page, "Cancel"));
  await page.keyboard.press("Enter");
  await expectFocus(button(page, "Delete Gymnastics"));

  // Delete and confirm.
  await page.keyboard.press("Enter");
  await expectFocus(button(page, "Cancel"));
  await tabTo(page, back, button(page, "Yes, delete"));
  await page.keyboard.press("Enter");
  await expect(names(page)).toHaveText(ALL);
  await expectFocus(button(page, "Edit Health"));
});

const twice = [
  {
    what: "the time zone",
    async press(page: Page) {
      await saveZone(page).click();
      // Playwright will not click an aria-disabled button unless forced.
      await button(page, "Saving…").click({ force: true });
      await zoneSection(page).locator("form").press("Enter");
    },
  },
  {
    what: "a new category",
    async press(page: Page) {
      await add(page, "Gym");
      await button(page, "Saving…").click({ force: true });
      await nameField(addForm(page)).press("Enter");
    },
  },
  {
    what: "an edit",
    async press(page: Page) {
      await button(page, "Edit Work").click();
      await button(page, "Save").dblclick();
    },
  },
  {
    what: "a delete",
    async press(page: Page) {
      await button(page, "Delete Work").click();
      await button(page, "Yes, delete").click();
      await button(page, "Deleting…").click({ force: true });
    },
  },
];

for (const { what, press } of twice) {
  test(`11: pressing twice sends ${what} once`, async ({ page, request }) => {
    await openSettings(page);
    await stubWill(request, { writes: "hold" });

    await press(page);

    await expect
      .poll(async () => (await changes(page)).length)
      .toBeGreaterThan(0);
    await releaseHeld(request);
    await expect(page.getByRole("button", { name: /ing…$/ })).toHaveCount(0);
    expect(await changes(page)).toHaveLength(1);
  });
}

test("12: a slow session check says the server is starting up", async ({
  page,
  request,
}) => {
  await signIn(page);
  await stubWill(request, { me: "hold" });
  const openedAt = Date.now();
  await page.goto("/settings");

  const status = page.getByRole("status");
  await expect(status).toHaveText("Loading…");
  await expect(status).toHaveText(
    "The server is starting up. This can take a minute.",
    { timeout: 10_000 },
  );
  expect(Date.now() - openedAt).toBeGreaterThanOrEqual(5000);
  await releaseHeld(request);
  await expect(names(page)).toHaveText(ALL);
});
