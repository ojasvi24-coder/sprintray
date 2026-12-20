import { expect, test, type Page } from "@playwright/test";

async function signIn(page: Page, name: string) {
  await page.goto("/login");
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

test.describe.configure({ mode: "serial" });

// Every screen, both themes, phone width: no console error, no sideways scroll, no dead internal link.
for (const theme of ["dark", "light"] as const) {
  test(`every main screen is clean in the ${theme} theme at phone width`, async ({ page, context }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on("console", (m) => { if (m.type() === "error") errors.push(`${page.url()} ${m.text()}`); });
    page.on("pageerror", (e) => errors.push(`${page.url()} ${e}`));
    await context.addCookies([{ name: "sp_theme", value: theme, url: "http://localhost:3210" }]);
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, "Priya Raman");
    await page.goto("/patients");
    const patient = (await page.locator('a[href^="/patients/"]:not([href="/patients/new"])').first().getAttribute("href"))!;
    const pages = ["/", "/start", "/billing/aging", "/patients", patient, "/schedule", "/schedule/new", "/schedule/recalls", "/cases", "/claims", "/insights", "/inbox"];
    const dead: string[] = [];
    for (const path of pages) {
      const res = await page.goto(path);
      expect(res?.status(), path).toBeLessThan(400);
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(1);
      const hrefs = await page.$$eval('a[href^="/"]', (as) => [...new Set(as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!))].filter((h) => !h.startsWith("/api") && !h.includes("#")));
      for (const h of hrefs.slice(0, 40)) {
        const r = await page.request.get(h);
        if (r.status() >= 400) dead.push(`${path} -> ${h} (${r.status()})`);
      }
    }
    expect(dead).toEqual([]);
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });
}

test("a booking conflict names the visit, keeps the form, and one click takes the next free slot", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, "Sam Okafor");
  await page.goto("/patients");
  const hrefs = await page.locator('a[href^="/patients/"]:not([href="/patients/new"])').evaluateAll((as) => as.slice(0, 2).map((a) => (a as HTMLAnchorElement).getAttribute("href")!.split("/").pop()!));
  const day = new Date(Date.now() + 30 * 86_400_000);
  while ([0, 6].includes(day.getUTCDay())) day.setUTCDate(day.getUTCDate() + 1);
  const date = day.toISOString().slice(0, 10);
  const fill = async (patient: string, time: string, chair: number) => {
    await page.goto(`/schedule/new?patient=${patient}`);
    await page.getByLabel("Date").fill(date);
    await page.getByLabel("Start time").fill(time);
    await page.getByLabel("Length").selectOption("60");
    await page.getByLabel("Chair").selectOption({ index: chair });
  };
  await fill(hrefs[0], "09:00", 0);
  await page.getByRole("button", { name: "Book visit" }).click();
  await page.waitForURL(`**/schedule?day=${date}`);

  await fill(hrefs[1], "09:30", 0);
  await page.getByRole("button", { name: "Book visit" }).click();
  const alert = page.getByRole("alert").filter({ hasText: "Next free slot" });
  await expect(alert).toContainText(/booked 9:00 AM to 10:00 AM with /);
  await expect(page.getByLabel("Start time")).toHaveValue("09:30"); // the form kept what was typed
  await alert.getByRole("button", { name: /Book \d{1,2}:\d{2} (AM|PM) instead/ }).click();
  await page.waitForURL(`**/schedule?day=${date}`);
});
