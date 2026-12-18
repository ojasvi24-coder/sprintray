import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { TEST_DATABASE_URL } from "../test/db-url";

// Opens every patient chart and every case page. No error boundary, no console errors, and every case viewer paints.
async function signIn(page: Page, name: string) {
  await page.goto("/login");
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

async function ids(table: "Patient" | "Case"): Promise<string[]> {
  const c = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await c.connect();
  try { return (await c.query(`select id from "${table}" order by id`)).rows.map((r) => r.id as string); } finally { await c.end(); }
}

function watch(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  return errors;
}

test("every patient chart opens without an error screen", async ({ page }) => {
  test.setTimeout(900_000);
  const errors = watch(page);
  await signIn(page, "Priya Raman");
  const bad: string[] = [];
  for (const id of await ids("Patient")) {
    const res = await page.goto(`/patients/${id}`);
    const broken = (res?.status() ?? 0) >= 400 || (await page.getByText("This screen could not load").count()) > 0;
    if (broken) bad.push(id);
  }
  expect(bad, `charts that failed: ${bad.slice(0, 10).join(", ")}`).toEqual([]);
  expect(errors).toEqual([]);
});

test("every case page opens and its scan viewer paints", async ({ page }) => {
  test.setTimeout(900_000);
  const errors = watch(page);
  await signIn(page, "Priya Raman");
  const bad: string[] = [];
  for (const id of await ids("Case")) {
    await page.goto(`/cases/${id}`);
    if ((await page.getByText("This screen could not load").count()) > 0) { bad.push(`${id}: error screen`); continue; }
    const viewer = page.getByTestId("mesh-viewer");
    if ((await viewer.count()) === 0) continue; // a case with no scan file shows an empty state, checked separately
    try {
      await expect(viewer.locator("canvas")).toBeVisible({ timeout: 15_000 });
      await expect(viewer).not.toContainText(/could not|failed/i, { timeout: 1_000 });
    } catch { bad.push(`${id}: viewer did not render`); }
  }
  expect(bad, bad.slice(0, 10).join("; ")).toEqual([]);
  expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
});
