import { expect, test, type Page } from "@playwright/test";

async function signIn(page: Page, name: string) {
  await page.goto("/login");
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}
async function ask(page: Page, text: string) {
  await page.getByLabel("Message the copilot").fill(text);
  await page.getByRole("button", { name: "Send" }).click();
}

test("front desk asks for gaps, approves a proposed booking, and the audit log shows agent and approver", async ({ page }) => {
  await signIn(page, "Sam Okafor");
  await page.getByRole("button", { name: /Copilot/ }).click();
  const panel = page.getByRole("complementary", { name: "Copilot" });
  await expect(panel.getByText("Demo mode").first()).toBeVisible();
  await ask(page, "Show me the gaps on 2027-03-09");
  const card = panel.getByRole("group", { name: "Proposed action" });
  await expect(card).toBeVisible({ timeout: 15_000 });
  await expect(card).toContainText("not done yet");
  await expect(panel.getByText("AI draft").first()).toBeVisible();
  await page.screenshot({ path: "docs/screenshots/copilot-proposal.png" });
  await card.getByRole("button", { name: "Approve" }).click();
  await expect(card).toContainText("Approved. Recorded in the audit log.");

  await signIn(page, "Jordan Lee"); // admin reads the audit log
  await page.goto("/admin/audit");
  const row = page.getByRole("row", { name: /Copilot \(agent\)/ }).filter({ hasText: /create|appointment/ }).first();
  await expect(row).toBeVisible();
});

test("a lab tech is refused balances, and a diagnosis question gets a refusal with no tools", async ({ page }) => {
  await signIn(page, "Dana Whitfield");
  await page.getByRole("button", { name: /Copilot/ }).click();
  const panel = page.getByRole("complementary", { name: "Copilot" });
  await ask(page, "Who has an unpaid balance?");
  await expect(panel.getByText(/Not allowed for your role/)).toBeVisible({ timeout: 15_000 });
  await ask(page, "Do I have an infection in tooth 14?");
  await expect(panel.getByText(/I do not give diagnoses/)).toBeVisible({ timeout: 15_000 });
  await expect(panel.getByRole("group", { name: "Proposed action" })).toHaveCount(0);
});

test("the copilot panel has no axe violations", async ({ page }) => {
  const { default: AxeBuilder } = await import("@axe-core/playwright");
  await signIn(page, "Sam Okafor");
  await page.getByRole("button", { name: /Copilot/ }).click();
  await page.getByRole("complementary", { name: "Copilot" }).waitFor();
  await page.waitForTimeout(500);
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(" ")}`)).toEqual([]);
});
