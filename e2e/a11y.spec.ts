import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Lighthouse's accessibility score is built from axe-core rules, so a clean axe run on every screen in both themes is the same bar.
async function signIn(page: Page, name: string) {
  await page.goto("/login");
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

const PAGES = ["/manager", "/start", "/schedule", "/schedule/new", "/cases", "/claims", "/billing/aging", "/insights", "PATIENT", "WEEK"];
for (const theme of ["dark", "light"] as const) {
  for (const p of PAGES) {
    test(`no axe violations on ${p === "PATIENT" ? "the patient chart" : p === "WEEK" ? "the week view" : p} in the ${theme} theme`, async ({ page, context }) => {
      test.setTimeout(150_000);
      await context.addCookies([{ name: "sp_theme", value: theme, url: "http://localhost:3210" }]);
      await page.setViewportSize({ width: 1280, height: 800 });
      await signIn(page, "Jordan Lee");
      let path = p;
      if (p === "PATIENT") { await page.goto("/patients"); path = (await page.locator('a[href^="/patients/"]:not([href="/patients/new"])').first().getAttribute("href"))!; }
      await page.goto(p === "WEEK" ? "/schedule" : path);
      if (p === "WEEK") await page.getByRole("button", { name: "Week" }).click();
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      await page.waitForTimeout(500);
      const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(r.violations.map((v) => `${v.id} (${v.nodes.length}) ${v.nodes[0]?.target.join(" ")}`)).toEqual([]);
    });
  }
}

test("with reduced motion on, nothing animates", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signIn(page, "Jordan Lee");
  await page.goto("/start");
  const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && (a.effect?.getTiming().duration as number) > 50).length);
  expect(running).toBe(0);
});
