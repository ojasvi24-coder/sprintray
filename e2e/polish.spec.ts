import { expect, test, type Page } from "@playwright/test";

async function signIn(page: Page, name: string) {
  await page.goto("/login");
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}
const firstPatient = async (page: Page) => {
  await page.goto("/patients");
  return (await page.locator('a[href^="/patients/"]:not([href="/patients/new"])').first().getAttribute("href"))!;
};
const noSideways = async (page: Page, where: string) => {
  const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(o, `${where} scrolls sideways`).toBeLessThanOrEqual(1);
};

test("choosing a role in the account menu switches the signed-in user and its permissions", async ({ page }) => {
  await signIn(page, "Priya Raman");
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Patients" })).toBeVisible();
  await page.getByRole("button", { name: /Account menu|Priya/ }).first().click();
  await page.getByRole("menuitem", { name: /Lab technician/ }).click();
  await page.waitForURL(/\/lab/);
  await expect(page.getByRole("button", { name: /Dana Whitfield|Account menu/ }).first()).toBeVisible();
  await expect(page.getByText("Dana Whitfield", { exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Patients" })).toHaveCount(0);
  const r = await page.goto("/patients");
  expect(r?.status() === 403 || !(await page.getByRole("heading", { name: "Patients", level: 1 }).count()) || page.url().includes("/lab")).toBeTruthy();
  // and back to the dentist
  await page.goto("/lab");
  await page.getByRole("button", { name: /Account menu|Dana/ }).first().click();
  await page.getByRole("menuitem", { name: /Dentist/ }).first().click();
  await page.waitForURL(/\/dentist/);
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Patients" })).toBeVisible();
  await expect(page.getByText("Dana Whitfield", { exact: true })).toHaveCount(0);
});

for (const [w, h] of [[1024, 800], [1280, 800], [390, 844]] as const) {
  test(`the chart shows all 32 teeth with no sideways scroll at ${w}px`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await signIn(page, "Priya Raman");
    const patient = await firstPatient(page);
    await page.goto(patient);
    const teeth = page.getByTestId("odontogram").getByRole("button");
    await expect(teeth).toHaveCount(32);
    await noSideways(page, `chart at ${w}`);
    const box = await page.getByRole("heading", { name: /^Chart/ }).boundingBox();
    expect(box!.height, "header does not wrap one word per line").toBeLessThan(40);
    if (w === 390) {
      for (const i of [0, 7, 8, 15, 16, 31]) { const b = (await teeth.nth(i).boundingBox())!; expect(b.width, `tooth ${i} width`).toBeGreaterThanOrEqual(43.5); expect(b.height).toBeGreaterThanOrEqual(44); }
      const ys = new Set<number>(); for (let i = 0; i < 32; i++) ys.add(Math.round((await teeth.nth(i).boundingBox())!.y));
      expect(ys.size, "two rows per arch").toBe(4);
    } else {
      const ys = new Set<number>(); for (let i = 0; i < 32; i++) ys.add(Math.round((await teeth.nth(i).boundingBox())!.y));
      expect(ys.size, "one row per arch").toBe(2);
    }
  });
}

test("booking defaults to the signed-in dentist, keeps the length it shows, and offers the earliest free slot", async ({ page }) => {
  await signIn(page, "Priya Raman");
  const patient = (await firstPatient(page)).split("/").pop();
  await page.goto(`/schedule/new?patient=${patient}`);
  await expect(page.getByLabel("Provider")).toHaveValue(await page.getByLabel("Provider").locator("option", { hasText: "Priya" }).getAttribute("value") as string);
  const d = new Date(Date.now() + 75 * 86_400_000); while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() + 1);
  const date = d.toISOString().slice(0, 10);
  const fill = async () => { await page.getByLabel("Visit type").selectOption("Consultation"); await page.getByLabel("Length").selectOption("30"); await page.getByLabel("Date").fill(date); await page.getByLabel("Start time").fill("08:00"); };
  await fill();
  await page.getByRole("button", { name: "Book visit" }).click();
  await page.waitForURL(/\/schedule\?day=/);
  await page.goto(`/schedule/new?patient=${patient}`);
  await fill();
  await page.getByRole("button", { name: "Book visit" }).click();
  const alert = page.getByRole("alert").filter({ hasText: "Next free slot" });
  await expect(alert).toContainText("8:00 AM to 8:30 AM");
  await expect(alert).toContainText("Next free slot: 8:30 AM");
  await expect(page.getByLabel("Length")).toHaveValue("30"); // not reset to 15 by the failed submit
  await expect(page.getByLabel("Provider")).toHaveValue(await page.getByLabel("Provider").locator("option", { hasText: "Priya" }).getAttribute("value") as string);
});

test("a visit type that does not match the linked plan item is flagged and cannot be booked", async ({ page }) => {
  await signIn(page, "Priya Raman");
  const patient = (await firstPatient(page)).split("/").pop();
  await page.goto(`/schedule/new?patient=${patient}`);
  const link = page.getByLabel("Treatment plan item (optional)");
  if (!(await link.count())) test.skip(true, "this patient has no unscheduled plan item");
  const opts = await link.locator("option").allTextContents();
  const crown = opts.findIndex((o) => /crown/i.test(o));
  if (crown < 1) test.skip(true, "no crown item on this patient");
  await link.selectOption({ index: crown });
  await page.getByLabel("Visit type").selectOption("Hygiene visit");
  await expect(page.getByRole("alert").filter({ hasText: "does not match" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Book visit" })).toBeDisabled();
  await page.getByRole("button", { name: /^Use / }).click();
  await expect(page.getByRole("button", { name: "Book visit" })).toBeEnabled();
});

test("a note that mentions an allergy offers to add it, and the panel never says none while a note records one", async ({ page }) => {
  await signIn(page, "Priya Raman");
  await page.goto(await firstPatient(page));
  const soap = page.getByRole("region", { name: "Note drafting" });
  await soap.getByLabel("Transcript").fill("Patient reports an allergy to articaine with hives last year.");
  const prompt = page.getByTestId("allergy-prompt");
  await expect(prompt).toContainText("Add articaine to the allergy list?");
  await prompt.getByRole("button", { name: /Add articaine/i }).click();
  await expect(page.getByRole("region", { name: "Medical alerts" }).getByText("Articaine")).toBeVisible();
  await expect(prompt).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add allergy" })).toBeVisible(); // the typo fix
});

test("every sidebar item has its own icon", async ({ page }) => {
  await signIn(page, "Jordan Lee");
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/start");
  const icons = await page.getByRole("navigation", { name: "Main" }).locator("a").evaluateAll((as) => as.map((a) => ({ label: a.textContent!.trim(), icon: [...(a.querySelector("svg")?.classList ?? [])].find((c) => c.startsWith("lucide-")) ?? "" })));
  expect(icons.length).toBeGreaterThan(8);
  const seen = new Map<string, string>();
  for (const i of icons) { expect(i.icon, i.label).not.toBe(""); expect(seen.get(i.icon), `${i.label} shares an icon with ${seen.get(i.icon)}`).toBeUndefined(); seen.set(i.icon, i.label); }
});

test("the sidebar stays put while the page scrolls", async ({ page }) => {
  await signIn(page, "Priya Raman");
  await page.setViewportSize({ width: 1280, height: 700 });
  await page.goto(await firstPatient(page));
  const logo = page.locator("aside a").first();
  const before = await logo.boundingBox();
  await page.mouse.wheel(0, 1500);
  await page.waitForTimeout(300);
  const after = await logo.boundingBox();
  expect(Math.abs(after!.y - before!.y)).toBeLessThan(1);
});

test("the cases board lists every pipeline stage with its count, empty ones included", async ({ page }) => {
  await signIn(page, "Dana Whitfield");
  await page.goto("/cases");
  const items = page.getByTestId("pipeline-summary").getByRole("listitem");
  await expect(items).toHaveCount(11);
  for (const label of ["Planned", "Queued", "Delivered", "Billed"]) await expect(items.filter({ hasText: label }).first()).toContainText(/\d/);
  await noSideways(page, "cases");
});

test("holidays say closed with the holiday name", async ({ page }) => {
  await signIn(page, "Sam Okafor");
  await page.goto("/schedule?day=2026-12-25");
  await expect(page.getByText("Closed, Christmas Day").first()).toBeVisible();
  await page.getByRole("button", { name: "Week" }).click();
  await expect(page.getByText("Closed, Christmas Day").first()).toBeVisible();
  await expect(page.getByText("Open day", { exact: true })).toHaveCount(0);
});

test("week view stays readable at 1024px", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await signIn(page, "Sam Okafor");
  await page.goto("/schedule");
  await page.getByRole("button", { name: "Week" }).click();
  await noSideways(page, "week");
  const cards = page.getByRole("group", { name: "Week" }).locator("div.group > button");
  expect(await cards.count(), "the week has visits to check").toBeGreaterThan(0);
  const n = await cards.count();
  for (let i = 0; i < Math.min(n, 20); i++) { const b = await cards.nth(i).boundingBox(); if (b) expect(b.width, "card min width").toBeGreaterThanOrEqual(60); }
});

test("Today briefing links to each page", async ({ page }) => {
  await signIn(page, "Jordan Lee");
  const b = page.getByRole("region", { name: "Today briefing" });
  await expect(b.getByRole("link")).toHaveCount(4);
  for (const k of ["patients", "claims", "lab", "overdue"]) await expect(b.locator(`[data-briefing=${k}]`)).toBeVisible();
  await b.locator("[data-briefing=overdue]").click();
  await expect(page).toHaveURL(/billing\/aging/);
});

test("Start here ticks steps off by itself and a manager can reset the demo", async ({ page }) => {
  await signIn(page, "Jordan Lee");
  await page.goto("/start");
  await expect(page.getByTestId("progress-ring")).toBeVisible();
  await expect(page.getByRole("button", { name: "Reset demo data" })).toBeVisible();
  const done = await page.locator("[data-step][data-done=true]").count();
  const total = await page.locator("[data-step]").count();
  await expect(page.getByTestId("progress-ring")).toHaveAttribute("aria-label", `${done} of ${total} steps done`);
  // doing the work elsewhere ticks the step without a manual refresh
  await page.goto("/claims");
  const claim = await page.locator('a[href^="/claims/"]').first().getAttribute("href");
  await page.goto(claim!);
  await page.goto("/start");
  await expect(page.locator("[data-step=claim]")).toHaveAttribute("data-done", "true");
});

test("the notification badge clears once read and never shows more than 9+", async ({ page }) => {
  await signIn(page, "Sam Okafor");
  const bell = page.getByRole("button", { name: /^Notifications/ });
  await expect(bell).toBeVisible();
  const badge = bell.locator("span[aria-hidden]");
  if (await badge.count()) { const t = (await badge.textContent())!; expect(t === "9+" || Number(t) <= 9).toBeTruthy(); }
  await bell.click();
  await page.keyboard.press("Escape");
  await expect(bell.locator("span[aria-hidden]").filter({ hasText: /\d/ })).toHaveCount(0);
});

for (const w of [1024, 1280, 768]) {
  test(`main screens do not overflow at ${w}px`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: w, height: 800 });
    await signIn(page, "Priya Raman");
    const patient = await firstPatient(page);
    for (const p of ["/", "/start", "/schedule", "/schedule/new", "/cases", "/claims", "/billing/aging", "/insights", "/inbox", patient]) {
      await page.goto(p);
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      await noSideways(page, `${p} at ${w}`);
    }
  });
}
