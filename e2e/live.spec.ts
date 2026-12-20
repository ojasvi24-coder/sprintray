import { expect, test, type Page } from "@playwright/test";

// Read-only checks that are safe against a deployed link: E2E_BASE_URL=https://your-link npx playwright test e2e/live.spec.ts
// They change nothing and do not depend on today's sample data.
async function signIn(page: Page, name: string) {
  await page.goto("/login");
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 });
}

const ROLES: [string, string[]][] = [
  ["Priya Raman", ["/", "/start", "/patients", "/schedule", "/cases", "/claims", "/billing/aging", "/fees", "/insights", "/inbox"]],
  ["Sam Okafor", ["/", "/start", "/patients", "/schedule", "/claims", "/billing/aging"]],
];

for (const [who, paths] of ROLES) {
  test(`${who}: every screen loads fast, clean and with no dead link`, async ({ page }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on("console", (m) => { if (m.type() === "error") errors.push(`${page.url()} ${m.text()}`); });
    page.on("pageerror", (e) => errors.push(`${page.url()} ${e}`));
    await signIn(page, who);
    const dead: string[] = [];
    const slow: string[] = [];
    for (const path of paths) {
      await page.goto(path); // first visit warms the server
      const t0 = Date.now();
      const res = await page.goto(path);
      const ms = Date.now() - t0;
      expect(res?.status(), path).toBeLessThan(400);
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      if (ms > 2000) slow.push(`${path} ${ms} ms`);
      const hrefs = await page.$$eval('a[href^="/"]', (as) => [...new Set(as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!))].filter((h) => !h.startsWith("/api") && !h.includes("#")));
      for (const h of hrefs.slice(0, 30)) { const r = await page.request.get(h); if (r.status() >= 400) dead.push(`${path} -> ${h} (${r.status()})`); }
    }
    expect(dead).toEqual([]);
    expect(slow, "pages over 2 s").toEqual([]);
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });
}

test("the footer disclaimer is present", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByText("Independent concept project, not affiliated with SprintRay.").first()).toBeVisible();
});
