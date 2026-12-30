// ID-03W acceptance case 9: both layouts, used by keyboard.
import { expect, type Page, test } from "@playwright/test";
import { signIn } from "./sign-in";
import { resetStub } from "./stub-control";
import { tabKey } from "./tab-key";

test.beforeEach(async ({ request }) => {
  await resetStub(request);
});

const link = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Main" }).getByRole("link", { name });
const heading = (page: Page, name: string) =>
  page.getByRole("heading", { name });

async function box(page: Page, selector: string) {
  const found = await page.locator(selector).boundingBox();
  if (!found) throw new Error(`${selector} is not shown`);
  return found;
}

const layouts = [
  { name: "a wide window", size: { width: 1280, height: 720 }, wide: true },
  { name: "a narrow window", size: { width: 375, height: 667 }, wide: false },
];

for (const { name, size, wide } of layouts) {
  test.describe(`9: ${name}`, () => {
    test.use({ viewport: size });

    test(`has ${wide ? "a sidebar" : "a bottom bar"}`, async ({ page }) => {
      await signIn(page);

      const nav = await box(page, "nav");
      const main = await box(page, "main");
      const today = await box(page, 'nav a[href="/"]');
      const calendar = await box(page, 'nav a[href="/calendar"]');
      const settings = await box(page, 'nav a[href="/settings"]');

      if (wide) {
        expect(nav.x + nav.width).toBeLessThanOrEqual(main.x);
        expect(calendar.y).toBeGreaterThan(today.y);
        expect(settings.y).toBeGreaterThan(calendar.y);
      } else {
        expect(nav.y).toBeGreaterThanOrEqual(main.y + main.height);
        expect(nav.y + nav.height).toBeCloseTo(size.height, 0);
        expect(calendar.x).toBeGreaterThan(today.x);
        expect(settings.x).toBeGreaterThan(calendar.x);
      }
      const width = await page.evaluate(
        () => document.documentElement.scrollWidth,
      );
      expect(width).toBeLessThanOrEqual(size.width);
    });

    test("is used by keyboard and marks the current page", async ({
      page,
      browserName,
    }) => {
      const tab = tabKey(browserName);
      await signIn(page);
      // Start again from the top of a freshly loaded page.
      await page.goto("/");
      await expect(heading(page, "Today")).toBeVisible();
      await expect(link(page, "Today")).toHaveAttribute("aria-current", "page");
      await expect(link(page, "Calendar")).not.toHaveAttribute("aria-current");

      // Log out, Today, Calendar, Settings.
      await page.keyboard.press(tab);
      await expect(page.getByRole("button", { name: "Log out" })).toBeFocused();
      await page.keyboard.press(tab);
      await expect(link(page, "Today")).toBeFocused();
      await page.keyboard.press(tab);
      await expect(link(page, "Calendar")).toBeFocused();
      await page.keyboard.press(tab);
      await expect(link(page, "Settings")).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL("/settings");
      await expect(heading(page, "Settings")).toBeVisible();
      await expect(page).toHaveTitle("Settings · GetShitDone");
      await expect(link(page, "Settings")).toHaveAttribute(
        "aria-current",
        "page",
      );

      await link(page, "Calendar").focus();
      await page.keyboard.press("Enter");

      await expect(page).toHaveURL("/calendar");
      await expect(heading(page, "Calendar")).toBeVisible();
      await expect(page).toHaveTitle("Calendar · GetShitDone");
      await expect(link(page, "Calendar")).toHaveAttribute(
        "aria-current",
        "page",
      );
      await expect(link(page, "Today")).not.toHaveAttribute("aria-current");

      // And back the other way, then out, without a mouse.
      await link(page, "Today").focus();
      await page.keyboard.press("Enter");
      await expect(heading(page, "Today")).toBeVisible();
      await expect(page).toHaveTitle("Today · GetShitDone");

      await page.getByRole("button", { name: "Log out" }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL("/login");
    });
  });
}
