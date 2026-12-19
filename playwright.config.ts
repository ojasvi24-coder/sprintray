import { defineConfig } from "@playwright/test";
import { TEST_DATABASE_URL } from "./test/db-url";

// Runs a production build against the test database, so your dev data and dev server are left alone.
const PORT = 3210;
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  timeout: 60_000,
  globalSetup: "./e2e/global-setup.ts",
  // Uses the installed Google Chrome. Set E2E_CHANNEL=chromium after `npx playwright install chromium`.
  use: { baseURL: `http://localhost:${PORT}`, channel: process.env.E2E_CHANNEL ?? "chrome", viewport: { width: 1280, height: 1100 }, timezoneId: "Asia/Tokyo", storageState: { cookies: [], origins: [{ origin: `http://localhost:${PORT}`, localStorage: [{ name: "sp_tour_done", value: "1" }] }] }, trace: "retain-on-failure" },
  webServer: {
    // CI builds in its own earlier step; locally this builds first so the test always runs the current code.
    command: process.env.CI ? `npm run start -- -p ${PORT}` : `npm run build && npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    timeout: 400_000,
    reuseExistingServer: false,
    env: { DATABASE_URL: TEST_DATABASE_URL, DEMO_MODE: "true", AUTH_TRUST_HOST: "true" },
  },
});
