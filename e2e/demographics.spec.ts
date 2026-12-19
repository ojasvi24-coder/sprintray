import { expect, test, type Page } from "@playwright/test";

async function signIn(page: Page, name: string) {
  await page.goto("/login");
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

async function openFirstPatient(page: Page) {
  await page.goto("/patients");
  await page.locator('a[href^="/patients/"]:not([href="/patients/new"])').first().click();
  await page.waitForURL(/\/patients\/.+/);
}

test("front desk edits demographics, it persists and is audited; the dentist has no form", async ({ page }) => {
  await signIn(page, "Sam Okafor");
  await openFirstPatient(page);
  const url = page.url();
  await page.getByText("Edit contact details and guardian").click();
  await page.getByLabel("City").fill("Testville");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await page.reload();
  await page.getByText("Edit contact details and guardian").click();
  await expect(page.getByLabel("City")).toHaveValue("Testville");

  // The dentist's role has no demographics permission, so the form is not offered.
  await page.context().clearCookies();
  await signIn(page, "Priya Raman");
  await page.goto(url);
  await expect(page.getByText("Edit contact details and guardian")).toHaveCount(0);

  await page.context().clearCookies();
  await signIn(page, "Jordan Lee");
  await page.goto("/admin/audit?action=update&entity=patient");
  const row = page.getByRole("row").filter({ hasText: "Sam Okafor" }).first();
  await expect(row).toContainText("Testville");
});
