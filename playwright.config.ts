import { defineConfig } from "@playwright/test";
import { TEST_DATABASE_URL } from "./test/db-url";

// Runs a production build against the test database, so your dev data and dev server are left alone.
const PORT = 3210;
// E2E_BASE_URL points the read-only live checks (e2e/live.spec.ts) at a deployed link instead of the local build.
const LIVE = process.env.E2E_BASE_URL?.replace(/\/$/, "");
const BASE = LIVE ?? `http://localhost:${PORT}`;
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  timeout: 60_000,
  globalSetup: LIVE ? undefined : "./e2e/global-setup.ts",
  // Uses the installed Google Chrome. Set E2E_CHANNEL=chromium after `npx playwright install chromium`.
  use: { baseURL: BASE, channel: process.env.E2E_CHANNEL ?? "chrome", viewport: { width: 1280, height: 1100 }, timezoneId: "Asia/Tokyo", storageState: { cookies: [], origins: [{ origin: BASE, localStorage: [{ name: "sp_tour_done", value: "1" }] }] }, trace: "retain-on-failure" },
  webServer: LIVE ? undefined : {
    // CI builds in its own earlier step; locally this builds first so the test always runs the current code.
    command: process.env.CI ? `npm run start -- -p ${PORT}` : `npm run build && npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    timeout: 900_000,
    reuseExistingServer: false,
    env: { DATABASE_URL: TEST_DATABASE_URL, DEMO_MODE: "true", AUTH_TRUST_HOST: "true" },
  },
});
