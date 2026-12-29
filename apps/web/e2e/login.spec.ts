// ID-03W acceptance cases 1 to 8, numbered as in the ticket. Case 9 is in
// navigation.spec.ts.
import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { EMAIL, fillLogin, PASSWORD, signIn } from "./sign-in";
import {
  endSessions,
  received,
  releaseHeld,
  resetStub,
  stubWill,
} from "./stub-control";

test.beforeEach(async ({ request }) => {
  await resetStub(request);
});

// Next.js has an alert of its own outside <main> and <header>.
const alert = (page: Page) => page.getByRole("main").getByRole("alert");
const heading = (page: Page, name: string) =>
  page.getByRole("heading", { name });
const navLink = (page: Page, name: string) =>
  page.getByRole("navigation").getByRole("link", { name });
const logOutButton = (page: Page) =>
  page.getByRole("button", { name: "Log out" });
const accountName = (page: Page) =>
  page.getByRole("banner").getByText("Sam", { exact: true });
const retry = (page: Page) => page.getByRole("button", { name: "Try again" });

async function expectNothingPrivate(page: Page) {
  await expect(accountName(page)).toHaveCount(0);
  await expect(heading(page, "Today")).toHaveCount(0);
  await expect(heading(page, "Calendar")).toHaveCount(0);
}

// Notes, in every page loaded from now on, whether private content was ever on
// screen, however briefly.
async function watchForPrivateContent(context: BrowserContext) {
  await context.addInitScript(() => {
    new MutationObserver(() => {
      const shown = [...document.querySelectorAll("h1, header span")].some(
        (element) => /^(Today|Calendar|Sam)$/.test(element.textContent ?? ""),
      );
      if (shown) sessionStorage.setItem("private-was-shown", "yes");
    }).observe(document, { childList: true, subtree: true });
  });
}

const privateWasShown = (page: Page) =>
  page.evaluate(() => sessionStorage.getItem("private-was-shown"));

test("1: a signed-out visitor logs in and lands where they were going", async ({
  page,
  context,
  request,
}) => {
  await page.goto("/calendar");

  await expect(page).toHaveURL("/login?next=%2Fcalendar");
  await expect(heading(page, "Log in")).toBeVisible();
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await fillLogin(page);

  await expect(page).toHaveURL("/calendar");
  await expect(heading(page, "Calendar")).toBeVisible();
  await expect(accountName(page)).toBeVisible();

  const sent = await received(request);
  const login = sent.find((one) => one.path === "/api/v1/auth/login");
  expect(JSON.parse(login?.body ?? "")).toEqual({
    email: EMAIL,
    password: PASSWORD,
  });
  expect(login?.headers.cookie).toContain(
    `csrf=${login?.headers["x-xsrf-token"]}`,
  );
  // Both cookies of the login response came through the forwarding.
  const names = (await context.cookies()).map((one) => one.name).sort();
  expect(names).toEqual(["csrf", "session"]);
});

test("2: a wrong password shows a message and keeps the email", async ({
  page,
  request,
}) => {
  await stubWill(request, { login: "badCredentials" });
  await page.goto("/login?next=%2Fcalendar");
  await fillLogin(page);

  await expect(alert(page)).toHaveText("The email or password is wrong.");
  await expect(page.getByLabel("Email")).toHaveValue(EMAIL);
  // A 401, but not a reason to leave the screen or forget where to go.
  await expect(page).toHaveURL("/login?next=%2Fcalendar");

  await stubWill(request, { login: "ok" });
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL("/calendar");
});

test("3: after too many attempts, says how long to wait", async ({
  page,
  request,
}) => {
  await stubWill(request, { login: "tooManyAttempts" });
  await page.goto("/login");
  await fillLogin(page);

  await expect(alert(page)).toHaveText(
    "Too many failed attempts. Try again in 15 minutes.",
  );
});

const elsewhere = [
  "//example.com",
  "/\\example.com",
  "https://example.com",
  "http://example.com/calendar",
  "/\t/example.com",
  "/.//example.com",
  "javascript:alert(1)",
  "//[",
];

for (const next of elsewhere) {
  test(`4: ignores next=${JSON.stringify(next)}`, async ({ page }) => {
    const left: string[] = [];
    // By host: this page's own address mentions example.com too.
    const otherSite = (url: URL) => url.hostname === "example.com";
    await page.route(otherSite, (route) => {
      left.push(route.request().url());
      return route.abort();
    });
    await page.goto(`/login?next=${encodeURIComponent(next)}`);
    await fillLogin(page);

    await expect(heading(page, "Today")).toBeVisible();
    await expect(page).toHaveURL("/");
    expect(left).toEqual([]);
  });
}

async function register(page: Page) {
  await page.goto("/register#invite=the-token");
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Display name").fill("Sam");
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
}

test("5: registering opens Today, already logged in", async ({
  page,
  request,
}) => {
  await register(page);

  await expect(heading(page, "Today")).toBeVisible();
  await expect(page).toHaveURL("/");
  await expect(accountName(page)).toBeVisible();
  const sent = await received(request);
  const login = sent.find((one) => one.path === "/api/v1/auth/login");
  expect(JSON.parse(login?.body ?? "")).toEqual({
    email: EMAIL,
    password: PASSWORD,
  });
});

test("5: goes to login if the automatic login fails", async ({
  page,
  request,
}) => {
  await stubWill(request, { login: "fails" });
  await register(page);

  await expect(page).toHaveURL("/login");
  await expect(heading(page, "Log in")).toBeVisible();
});

test("a signed-out visitor stays on register and keeps the token", async ({
  page,
  request,
}) => {
  // Keeps the form on screen after the first try.
  await stubWill(request, { register: "invalidFields" });
  await register(page);

  await expect(page.getByText("Enter a valid email address")).toBeVisible();
  await expect(page).toHaveURL("/register");
  await stubWill(request, { register: "created" });
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(heading(page, "Today")).toBeVisible();

  const sent = await received(request);
  // The CSRF cookie came from a GET /me that answered "not logged in".
  expect(sent[0]?.path).toBe("/api/v1/me");
  const bodies = sent
    .filter((one) => one.path === "/api/v1/auth/register")
    .map((one) => JSON.parse(one.body).invitationToken);
  expect(bodies).toEqual(["the-token", "the-token"]);
});

test("6: after logging out, Back shows nothing private", async ({
  page,
  context,
}) => {
  await signIn(page);
  await navLink(page, "Calendar").click();
  await expect(heading(page, "Calendar")).toBeVisible();
  await page.evaluate(() => Object.assign(window, { inMemory: "Sam" }));

  await logOutButton(page).click();

  await expect(page).toHaveURL("/login");
  await expect(heading(page, "Log in")).toBeVisible();
  // A fresh page, so nothing is left over in memory.
  expect(await page.evaluate(() => "inMemory" in window)).toBe(false);

  await watchForPrivateContent(context);
  await page.goBack();

  await expect(page).toHaveURL(/\/login\?next=/);
  await expect(heading(page, "Log in")).toBeVisible();
  await expectNothingPrivate(page);
  expect(await privateWasShown(page)).toBeNull();
});

// Playwright turns off the browser's back/forward cache, so the two events that
// go with it are raised by hand.
function raise(page: Page, type: "pagehide" | "pageshow") {
  return page.evaluate((name) => {
    window.dispatchEvent(new PageTransitionEvent(name, { persisted: true }));
  }, type);
}

for (const events of [["pagehide", "pageshow"], ["pageshow"]] as const) {
  test(`6: a page brought back by ${events.join(" and ")} hides first`, async ({
    page,
    request,
  }) => {
    await signIn(page);
    // Logged out elsewhere since, and the API is slow to say so.
    await endSessions(request);
    await stubWill(request, { me: "hold" });

    for (const event of events) await raise(page, event);

    await expect(page.getByRole("status")).toHaveText("Loading…");
    await expectNothingPrivate(page);

    await releaseHeld(request);
    await expect(page).toHaveURL("/login?next=%2F");
  });
}

test("6: a page brought back while still logged in shows again", async ({
  page,
}) => {
  await signIn(page);
  await raise(page, "pagehide");
  await expectNothingPrivate(page);

  await raise(page, "pageshow");

  await expect(heading(page, "Today")).toBeVisible();
  await expect(accountName(page)).toBeVisible();
});

test("6: a logout that does not arrive keeps the person logged in", async ({
  page,
  request,
}) => {
  await signIn(page);
  await stubWill(request, { logout: "fails" });
  await logOutButton(page).click();

  await expect(page.getByRole("banner").getByRole("alert")).toHaveText(
    "Could not log out. You are still logged in. Try again.",
  );
  await expect(page).toHaveURL("/");
  await expect(heading(page, "Today")).toBeVisible();

  await stubWill(request, { logout: "ok" });
  await logOutButton(page).click();
  await expect(page).toHaveURL("/login");
});

test("7: an ended session opens login on the next page", async ({
  page,
  request,
}) => {
  await signIn(page);
  await endSessions(request);

  await navLink(page, "Calendar").click();

  await expect(page).toHaveURL("/login?next=%2Fcalendar");
  await expectNothingPrivate(page);
  await fillLogin(page);
  await expect(page).toHaveURL("/calendar");
});

test("7: logging out of an ended session counts as logged out", async ({
  page,
  request,
}) => {
  await signIn(page);
  await endSessions(request);

  await logOutButton(page).click();

  // Plain /login: the next person is not sent to this one's page.
  await expect(page).toHaveURL("/login");
  await expect(heading(page, "Log in")).toBeVisible();
});

const outages = [
  {
    name: "no connection",
    async start(page: Page) {
      await page.route("**/api/**", (route) => route.abort());
    },
    async end(page: Page) {
      await page.unroute("**/api/**");
    },
  },
  {
    name: "a server error",
    async start(page: Page) {
      await stubWill(page.request, { me: "fails" });
    },
    async end(page: Page) {
      await stubWill(page.request, { me: "ok" });
    },
  },
];

for (const outage of outages) {
  test(`8: offers a retry, with no redirect, on ${outage.name}`, async ({
    page,
  }) => {
    await signIn(page);
    await outage.start(page);

    await page.goto("/");

    await expect(alert(page)).toContainText("Could not reach the server.");
    await expect(page).toHaveURL("/");
    await expect(heading(page, "Today")).toHaveCount(0);

    await outage.end(page);
    await retry(page).click();
    await expect(heading(page, "Today")).toBeVisible();
    await expect(accountName(page)).toBeVisible();
  });
}

test("shows a loading state until the session is confirmed", async ({
  page,
  request,
}) => {
  await signIn(page);
  await stubWill(request, { me: "hold" });

  await page.goto("/calendar");

  await expect(page.getByRole("status")).toHaveText("Loading…");
  await expectNothingPrivate(page);
  await releaseHeld(request);
  await expect(heading(page, "Calendar")).toBeVisible();
});

test("works with a keyboard only", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Log in" })).toBeEnabled();

  await page.getByLabel("Email").focus();
  await page.keyboard.type(EMAIL);
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Password")).toBeFocused();
  await page.keyboard.type(PASSWORD);
  await page.keyboard.press("Enter");

  await expect(heading(page, "Today")).toBeVisible();
});
