import { defineConfig, devices } from "@playwright/test";
import { STUB_PORT, STUB_URL } from "./e2e/stub-address";

// The start script reads WEB_PORT too.
const baseURL = `http://localhost:${process.env.WEB_PORT || 4310}`;

export default defineConfig({
  testDir: "./e2e",
  forbidOnly: !!process.env.CI,
  // The tests share one stub API, so they take turns.
  workers: 1,
  // Kept only for a test that fails. CI uploads it, since a rare failure may
  // not happen again.
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  // Never test a server that is already listening. It may be another project's.
  webServer: [
    {
      command: "node e2e/stub-api.mts",
      env: { STUB_PORT: String(STUB_PORT) },
      url: `${STUB_URL}/__stub/requests`,
      reuseExistingServer: false,
    },
    {
      // The test:e2e script builds first. Building here would leave time for
      // another server to take the port, and Playwright would test that one.
      command: "npm run start",
      url: baseURL,
      reuseExistingServer: false,
    },
  ],
});
