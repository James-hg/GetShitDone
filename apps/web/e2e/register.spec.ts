// ID-01W acceptance cases, numbered as in the ticket. Cases 10 and 11 are
// shown by hand.
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from "@playwright/test";
import { STUB_URL } from "./stub-address";
import type { Behaviour, RecordedRequest } from "./stub-api.mjs";
import { tabKey } from "./tab-key";

// The examples in the contract.
const TOKEN = "q7RkV0m3c1Jx9TnB2sLw8YpZ5aHd4GfE6uKiOo7QrXM";
const DETAILS = {
  email: "sam@example.com",
  displayName: "Sam",
  password: "seven quiet otters",
};

test.beforeEach(async ({ request }) => {
  await request.post(`${STUB_URL}/__stub/reset`);
});

async function stubWill(request: APIRequestContext, behaviour: Behaviour) {
  await request.post(`${STUB_URL}/__stub/behaviour`, { data: behaviour });
}

async function received(request: APIRequestContext) {
  const response = await request.get(`${STUB_URL}/__stub/requests`);
  return (await response.json()) as RecordedRequest[];
}

async function registrations(request: APIRequestContext) {
  const all = await received(request);
  return all.filter((one) => one.path === "/api/v1/auth/register");
}

const email = (page: Page) => page.getByLabel("Email");
const displayName = (page: Page) => page.getByLabel("Display name");
const password = (page: Page) => page.getByLabel("Password");
const submit = (page: Page) => page.getByRole("button");
// Next.js has an alert of its own outside <main>.
const alert = (page: Page) => page.getByRole("main").getByRole("alert");
const success = (page: Page) =>
  page.getByRole("heading", { name: "Account created" });

async function openLink(page: Page, token = TOKEN) {
  await page.goto(`/register#invite=${token}`);
  await expect(submit(page)).toBeVisible();
}

async function fill(page: Page) {
  await email(page).fill(DETAILS.email);
  await displayName(page).fill(DETAILS.displayName);
  await password(page).fill(DETAILS.password);
}

test("1: shows the form and removes the token from the address", async ({
  page,
  request,
}) => {
  const logged: string[] = [];
  page.on("console", (message) => logged.push(message.text()));

  await page.goto("/");
  await openLink(page);
  await expect(page).toHaveURL("/register");

  // Next.js writes its own idea of the address into history when its state
  // changes. Make it do that, and record what it writes.
  await page.evaluate(() => {
    const scope = window as unknown as {
      next: { router: { refresh(): void } };
      written: string[];
    };
    const original = history.replaceState.bind(history);
    scope.written = [];
    history.replaceState = (data, unused, url) => {
      scope.written.push(String(url));
      original(data, unused, url);
    };
    scope.next.router.refresh();
  });
  const written = () =>
    page.evaluate(() => (window as unknown as { written: string[] }).written);
  await expect.poll(async () => (await written()).length).toBeGreaterThan(0);
  expect((await written()).join()).not.toContain(TOKEN);
  await expect(page).toHaveURL("/register");

  const stored = await page.evaluate(() =>
    JSON.stringify([
      history.state,
      { ...localStorage },
      { ...sessionStorage },
      document.cookie,
    ]),
  );
  expect(stored).not.toContain(TOKEN);
  expect(logged.join()).not.toContain(TOKEN);
  expect(await received(request)).toEqual([]);

  await page.goBack();
  await expect(page).toHaveURL("/");
  await page.goForward();
  await expect(page).toHaveURL("/register");
});

test("2: without a token, explains and shows no form", async ({ page }) => {
  await page.goto("/register");

  await expect(page.getByText("You need an invitation link")).toBeVisible();
  await expect(page.locator("form, input, button")).toHaveCount(0);
  await expect(page.getByRole("navigation")).toHaveCount(0);
});

test("3: sends the body in the contract and reports success", async ({
  page,
  request,
}) => {
  await openLink(page);
  await fill(page);
  await submit(page).click();

  await expect(success(page)).toBeVisible();
  const [sent, ...more] = await registrations(request);
  expect(more).toEqual([]);
  expect(sent?.method).toBe("POST");
  expect(sent?.headers["content-type"]).toBe("application/json");
  expect(JSON.parse(sent?.body ?? "")).toEqual({
    ...DETAILS,
    invitationToken: TOKEN,
  });
});

test("4: gets a CSRF cookie first, then sends it back", async ({
  page,
  context,
  request,
}) => {
  expect(await context.cookies()).toEqual([]);
  await openLink(page);
  await fill(page);
  await submit(page).click();
  await expect(success(page)).toBeVisible();

  const sent = await received(request);
  expect(sent.map((one) => `${one.method} ${one.path}`)).toEqual([
    "GET /api/v1/me",
    "POST /api/v1/auth/register",
  ]);
  const cookie = (await context.cookies()).find((one) => one.name === "csrf");
  expect(sent[1]?.headers["x-xsrf-token"]).toBe(cookie?.value);
  expect(sent[1]?.headers.cookie).toContain(`csrf=${cookie?.value}`);
});

test("5: keeps both cookies from a forwarded response", async ({
  page,
  context,
}) => {
  await openLink(page);
  await fill(page);
  await submit(page).click();
  await expect(success(page)).toBeVisible();

  const cookies = await context.cookies();
  expect(
    cookies
      .map(({ name, domain, httpOnly }) => ({ name, domain, httpOnly }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  ).toEqual([
    { name: "csrf", domain: "localhost", httpOnly: false },
    { name: "session", domain: "localhost", httpOnly: true },
  ]);
});

test("6: shows field errors beside their fields", async ({ page, request }) => {
  await stubWill(request, "invalidFields");
  await openLink(page);
  await fill(page);
  await submit(page).click();

  const field = (input: ReturnType<typeof email>) =>
    page.locator("div", { has: input });
  await expect(
    field(email(page)).getByText("Enter a valid email address"),
  ).toBeVisible();
  await expect(
    field(password(page)).getByText("Use at least 15 characters", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(email(page)).toHaveAccessibleDescription(
    "Enter a valid email address",
  );
  await expect(password(page)).toHaveAccessibleDescription(
    "Use at least 15 characters. A short phrase works well. Use at least 15 characters",
  );
  await expect(email(page)).toBeFocused();
  await expect(email(page)).toHaveValue(DETAILS.email);
  await expect(displayName(page)).toHaveValue(DETAILS.displayName);
  await expect(password(page)).toHaveValue(DETAILS.password);
});

test.describe("7: says what went wrong and allows another try", () => {
  async function sendAgain(page: Page) {
    await submit(page).click();
    await expect(success(page)).toBeVisible();
  }

  test("for an invitation that cannot be used", async ({ page, request }) => {
    await stubWill(request, "invitationInvalid");
    await openLink(page);
    await fill(page);
    await submit(page).click();

    await expect(alert(page)).toHaveText(
      "This invitation link may have expired or already been used. Ask for a new one.",
    );
    await stubWill(request, "created");
    await sendAgain(page);
  });

  test("for an unknown code", async ({ page, request }) => {
    await stubWill(request, "unknownCode");
    await openLink(page);
    await fill(page);
    await submit(page).click();

    await expect(alert(page)).toHaveText(
      "Something went wrong. Check your connection and try again. Reference: 0b9c6f0e-6f3f-4c0b-8f63-0a1d5a5b8f10",
    );
    await stubWill(request, "created");
    await sendAgain(page);
  });

  test("for no connection", async ({ page, context }) => {
    await openLink(page);
    await fill(page);
    await context.setOffline(true);
    await submit(page).click();

    await expect(alert(page)).toHaveText(
      "Something went wrong. Check your connection and try again.",
    );
    await context.setOffline(false);
    await sendAgain(page);
  });
});

test("8: sends once while waiting, and explains a long wait", async ({
  page,
  request,
}) => {
  await stubWill(request, "hold");
  await openLink(page);
  await fill(page);

  const pressedAt = Date.now();
  await submit(page).click();
  // Playwright will not click an aria-disabled button unless forced.
  await submit(page).click({ force: true });
  await password(page).press("Enter");

  await expect(page.getByRole("status")).toBeEmpty();
  await expect(page.getByRole("status")).toContainText("starting up", {
    timeout: 10_000,
  });
  expect(Date.now() - pressedAt).toBeGreaterThanOrEqual(5000);
  await submit(page).click({ force: true });
  expect(await registrations(request)).toHaveLength(1);

  await request.post(`${STUB_URL}/__stub/release`);
  await expect(success(page)).toBeVisible();
  expect(await registrations(request)).toHaveLength(1);
});

test("9: works with a keyboard only", async ({
  page,
  request,
  browserName,
}) => {
  const tab = tabKey(browserName);
  await stubWill(request, "invalidFields");
  await openLink(page);

  await page.keyboard.press(tab);
  await expect(email(page)).toBeFocused();
  await page.keyboard.type(DETAILS.email);
  await page.keyboard.press(tab);
  await expect(displayName(page)).toBeFocused();
  await page.keyboard.type(DETAILS.displayName);
  await page.keyboard.press(tab);
  await expect(password(page)).toBeFocused();
  await page.keyboard.type(DETAILS.password);
  await page.keyboard.press(tab);
  await expect(submit(page)).toBeFocused();
  await page.keyboard.press("Enter");

  // The errors bring focus back to the first field concerned.
  await expect(email(page)).toBeFocused();
  await stubWill(request, "created");
  await page.keyboard.press("Enter");

  await expect(success(page)).toBeFocused();
});

test("uses a new link pasted into the same tab", async ({ page, request }) => {
  await openLink(page, "first-token");
  await openLink(page, "second-token");
  await expect(page).toHaveURL("/register");
  await fill(page);
  await submit(page).click();
  await expect(success(page)).toBeVisible();

  const [sent] = await registrations(request);
  expect(JSON.parse(sent?.body ?? "")).toMatchObject({
    invitationToken: "second-token",
  });
  await page.goBack();
  await expect(page).toHaveURL("/register");
});
