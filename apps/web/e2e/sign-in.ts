import { expect, type Page } from "@playwright/test";

// The stub accepts any password.
export const EMAIL = "sam@example.com";
export const PASSWORD = "seven quiet otters";

export async function fillLogin(page: Page) {
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
}

export async function signIn(page: Page) {
  await page.goto("/login");
  await fillLogin(page);
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  // Today's own reads are over, so none of them meets a session ended next.
  await expect(page.getByText("Loading…")).toHaveCount(0);
}
