import { expect, test } from "@playwright/test";

test("opens on Today", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
});

// Each row: start page, Tab presses needed to reach the link, link, URL.
const journeys = [
  { from: "/", presses: 2, link: "Calendar", url: "/calendar" },
  { from: "/calendar", presses: 1, link: "Today", url: "/" },
];

for (const { from, presses, link, url } of journeys) {
  test(`reaches ${link} by keyboard`, async ({ page, browserName }) => {
    // Safari on macOS skips links on Tab unless Option is held.
    const tab =
      browserName === "webkit" && process.platform === "darwin"
        ? "Alt+Tab"
        : "Tab";
    await page.goto(from);

    for (let press = 0; press < presses; press++) {
      await page.keyboard.press(tab);
    }
    await expect(page.getByRole("link", { name: link })).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(url);
    await expect(page.getByRole("heading", { name: link })).toBeVisible();
  });
}
