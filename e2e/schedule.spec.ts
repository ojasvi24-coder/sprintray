import { expect, test, type Page } from "@playwright/test";

const HOUR_PX = 80;
// The browser runs in Tokyo on purpose: the schedule must still show practice time.
const visit = (page: Page, from: string, to: string, kind = "") => page.getByRole("button", { name: new RegExp(`${kind}, ${from} to ${to},`) });

// The seeded visits sit on the practice's "today"; the board itself opens on the next working day.
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date());

async function signIn(page: Page, name: string) {
  await page.goto("/login");
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

async function drag(page: Page, from: ReturnType<typeof visit>, minutes: number) {
  const box = (await from.boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + 10;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + (minutes / 60) * HOUR_PX, { steps: 8 });
  await page.mouse.up();
}

test("front desk drags an appointment, it persists, and overlaps are refused", async ({ page, context }) => {
  await signIn(page, "Sam Okafor");
  await page.goto(`/schedule?day=${today()}`);

  const saved = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/schedule"));
  await drag(page, visit(page, "12:45 PM", "1:30 PM"), -60);
  await saved;
  await expect(page.getByRole("status")).toContainText("11:45 AM");
  await page.reload();
  await expect(visit(page, "11:45 AM", "12:30 PM")).toBeVisible();
  await expect(visit(page, "12:45 PM", "1:30 PM")).toHaveCount(0);

  // An overlap the browser already knows about: refused at once.
  await drag(page, visit(page, "11:45 AM", "12:30 PM"), -60);
  await expect(page.getByRole("alert").filter({ hasText: "Op 1 is already booked then." })).toBeVisible();

  // An overlap only the server knows about: someone else books 12:45 while this page is open.
  await page.reload();
  const other = await context.newPage();
  await other.goto(`/schedule?day=${today()}`);
  const booked = other.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/schedule"));
  await drag(other, visit(other, "1:45 PM", "2:15 PM", "Night guard delivery"), -60);
  await booked;
  await expect(other.getByRole("status")).toContainText("12:45 PM");
  await drag(page, visit(page, "2:30 PM", "3:30 PM"), -105);
  await expect(page.getByRole("alert").filter({ hasText: "Op 1 is already booked then." })).toBeVisible();
  await expect(visit(page, "2:30 PM", "3:30 PM")).toBeVisible(); // rolled back
});

test("lab tech gets 403 for notes and patient pages; the admin sees it in the audit log", async ({ page }) => {
  await signIn(page, "Sam Okafor");
  await page.goto("/patients");
  await page.locator('a[href^="/patients/"]:not([href="/patients/new"])').first().click();
  await page.waitForURL(/\/patients\/.+/);
  const id = new URL(page.url()).pathname.split("/").pop()!;
  expect((await page.request.get(`/api/v1/patients/${id}/notes`)).status()).toBe(403);

  await page.context().clearCookies();
  await signIn(page, "Dana Whitfield");
  expect((await page.request.get(`/api/v1/patients/${id}/notes`)).status()).toBe(403);
  expect((await page.goto(`/patients/${id}`))!.status()).toBe(403);
  expect((await page.goto("/admin/audit"))!.status()).toBe(403);

  await page.context().clearCookies();
  await signIn(page, "Jordan Lee");
  await page.goto("/admin/audit?action=login");
  await expect(page.getByRole("cell", { name: "Dana Whitfield" }).first()).toBeVisible();
});
