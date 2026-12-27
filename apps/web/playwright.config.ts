import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://localhost:4310";

export default defineConfig({
  testDir: "./e2e",
  forbidOnly: !!process.env.CI,
  use: { baseURL },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: {
    // The test:e2e script builds first. Building here would leave time for
    // another server to take the port, and Playwright would test that one.
    command: "npm run start",
    url: baseURL,
    // Never test a server that is already listening. It may be another project's.
    reuseExistingServer: false,
  },
});
