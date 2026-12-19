import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { TEST_DATABASE_URL } from "../test/db-url";

const stamp = Date.now().toString(36);
const email = `owner-${stamp}@example.test`;
const password = "a long passphrase for tests";

async function demoPatient(): Promise<{ id: string; first: string; last: string }> {
  const c = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await c.connect();
  try { return (await c.query(`select p.id, p."firstName" as first, p."lastName" as last from "Patient" p join "Practice" pr on pr.id = p."practiceId" where pr.slug is null limit 1`)).rows[0]; } finally { await c.end(); }
}

function watch(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  return errors;
}

test.describe.configure({ mode: "serial" });

test("a new practice signs up, sets up its chairs and providers, adds a patient and books a visit", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = watch(page);

  await page.goto("/signup");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Practice name").fill(`Harbor Dental ${stamp}`);
  await page.getByLabel("Your name").fill("Dr. Mina Park");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create practice" }).click();

  await page.waitForURL("**/setup");
  await expect(page.getByRole("heading", { name: /Set up Harbor Dental/ })).toBeVisible();
  await page.getByLabel("Chair or room name").fill("Room 1");
  await page.getByRole("button", { name: "Add chair" }).click();
  await expect(page.getByText("Room 1", { exact: true })).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill("Dr. Mina Park");
  await page.getByRole("button", { name: "Add provider" }).click();
  await expect(page.getByText("Dr. Mina Park · dentist")).toBeVisible();
  await page.getByRole("button", { name: "Finish setup" }).click();
  await page.waitForURL("**/manager");

  // The practice starts empty: none of the demo patients are visible.
  await page.goto("/patients");
  await expect(page.getByText("Maple Street")).toHaveCount(0);
  await page.getByRole("link", { name: "New patient" }).click();
  await page.getByLabel("First name").fill("Casey");
  await page.getByLabel("Last name").fill("Whitfield");
  await page.getByLabel("Date of birth").fill("1988-04-12");
  await page.getByLabel("Sex").selectOption("F");
  await page.getByRole("button", { name: "Add patient" }).click();
  await page.waitForURL(/\/patients\/[a-z0-9]+$/);
  await expect(page.getByText("This screen could not load")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /Casey Whitfield/ })).toBeVisible();

  // Book a visit for tomorrow and see it on the schedule.
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  await page.goto("/schedule/new");
  await page.getByLabel("Search patients").fill("Whitfield");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByRole("link", { name: /Casey Whitfield/ }).click();
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Date").fill(tomorrow);
  await page.getByLabel("Start time").fill("10:00");
  await page.getByRole("button", { name: "Book visit" }).click();
  await page.waitForURL(`**/schedule?day=${tomorrow}`); // back to the booked day, not today
  await expect(page.getByText("Casey Whitfield").first()).toBeVisible();
  expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
});

test("every main screen opens for an empty practice without an error", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = watch(page);
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  const bad: string[] = [];
  for (const path of ["/manager", "/patients", "/schedule", "/schedule/new", "/cases", "/claims", "/comms", "/inbox", "/insights", "/admin/audit", "/admin/team", "/setup"]) {
    const res = await page.goto(path);
    if ((res?.status() ?? 0) >= 400 || (await page.getByText("This screen could not load").count()) > 0) bad.push(path);
  }
  expect(bad).toEqual([]);
  expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
});

test("a new practice cannot reach another practice's patients, cases or scans", async ({ page, request }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  const demo = await demoPatient();
  await page.goto(`/patients/${demo.id}`);
  await expect(page.getByText(/could not be found|not found/i).first()).toBeVisible(); // streamed pages answer 200, so check what is shown
  expect(await page.content()).not.toContain(demo.last);
  const api = await request.get(`/api/v1/patients/${demo.id}`);
  expect(api.status()).toBeGreaterThanOrEqual(400);
  expect(await api.text()).not.toContain(demo.last);
});

test("the team page creates a one-time invitation link that a colleague can use", async ({ page, browser }) => {
  test.setTimeout(120_000);
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  await page.goto("/admin/team");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email").fill(`desk-${stamp}@example.test`);
  await page.getByLabel("Role").selectOption("FRONT_DESK");
  await page.getByRole("button", { name: "Create invitation link" }).click();
  const link = (await page.getByTestId("invite-link").textContent())!.trim();
  expect(link).toContain("/invite/");

  const other = await browser.newContext();
  const p2 = await other.newPage();
  await p2.goto(link);
  await p2.waitForLoadState("networkidle");
  await expect(p2.getByRole("heading", { name: /Join Harbor Dental/ })).toBeVisible();
  await p2.getByLabel("Your name").fill("Jo Desk");
  await p2.getByLabel("Choose a password").fill("front desk passphrase 1");
  await p2.getByRole("button", { name: "Join the practice" }).click();
  await p2.waitForURL("**/front-desk");
  expect((await p2.goto("/admin/team"))?.status()).toBe(403); // a front desk user cannot manage the team
  await p2.goto(link);
  await expect(p2.getByRole("heading", { name: "This invitation is not valid" })).toBeVisible(); // single use
  await other.close();
});
