import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { TEST_DATABASE_URL } from "../test/db-url";

async function aPatient() {
  const c = new pg.Client({ connectionString: TEST_DATABASE_URL }); await c.connect();
  try { const r = await c.query(`select "lastName", "birthDate" from "Patient" where "deletedAt" is null order by "lastName" limit 1`); return r.rows[0] as { lastName: string; birthDate: string }; }
  finally { await c.end(); }
}
async function say(page: Page, text: string) {
  await page.getByLabel("Your message").fill(text);
  await page.getByRole("button", { name: "Send message" }).click();
}

test("patient asks about hours, verifies, requests an appointment, asks for a person, and staff see both with a transcript", async ({ page }) => {
  const p = await aPatient();
  await page.goto("/portal");
  await expect(page.getByText("Emergency?")).toBeVisible();
  await say(page, "What are your office hours?");
  await expect(page.getByText(/8:00 AM to 5:00 PM/)).toBeVisible();

  await say(page, "I would like an appointment");
  await expect(page.getByText(/need to verify/i)).toBeVisible();

  await page.getByLabel("Last name").fill("Wrongname");
  await page.getByLabel("Birth date").fill(p.birthDate);
  await page.getByRole("button", { name: "Verify", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: /could not verify/i })).toBeVisible();

  await page.getByLabel("Last name").fill(p.lastName);
  await page.getByRole("button", { name: "Verify", exact: true }).click();
  await expect(page.getByText(/you are verified/i).first()).toBeVisible();

  await say(page, "I would like an appointment next week");
  await expect(page.getByText(/Request sent to the front desk/)).toBeVisible();
  await say(page, "Can I speak to a person?");
  await expect(page.getByText(/Sent to the front desk with this conversation/)).toBeVisible();
  await page.screenshot({ path: "docs/screenshots/portal-chat.png", fullPage: true });

  await page.goto("/login");
  await page.getByRole("button", { name: /Sam Okafor/ }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  await page.goto("/inbox");
  await expect(page.getByRole("heading", { name: /Escalated chat/ }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: /Appointment request/ }).first()).toBeVisible();
  await page.getByText("Conversation transcript").first().click();
  await expect(page.getByText("Can I speak to a person?").first()).toBeVisible();
  await page.screenshot({ path: "docs/screenshots/inbox.png" });
});

test("the portal has no axe violations and an emergency message gives emergency guidance", async ({ page }) => {
  await page.goto("/portal");
  await page.waitForTimeout(400);
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(" ")}`)).toEqual([]);
  await say(page, "my face is swelling and I can't breathe");
  await expect(page.getByText(/Call your local emergency number now/)).toBeVisible();
});

test("a tampered portal cookie is treated as not verified", async ({ page, context }) => {
  await context.addCookies([{ name: "sp_portal", value: "eyJwIjoieCIsImUiOjk5OTk5OTk5OTk5OTl9.forged", url: "http://localhost:3210" }]);
  await page.goto("/portal");
  await say(page, "Show my upcoming appointments");
  await expect(page.getByText(/after you verify/i)).toBeVisible();
});
