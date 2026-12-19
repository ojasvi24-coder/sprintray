import { expect, test, type Page } from "@playwright/test";

// The seeded visits sit on the practice's "today"; the board itself opens on the next working day.
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date());

async function signIn(page: Page, name: string) {
  await page.goto("/login");
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}
function watch(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  return errors;
}

test.describe.configure({ mode: "serial" });
let patientHref = "";

test("dentist charts a finding with surfaces and a note, plans a filling, and handles a declined item", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watch(page);
  await signIn(page, "Priya Raman");
  await page.goto("/patients");
  patientHref = (await page.locator('a[href^="/patients/"]:not([href="/patients/new"])').first().getAttribute("href"))!;
  await page.goto(patientHref);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  // Universal numbering is the default, FDI is one click away.
  await expect(page.getByRole("group", { name: "Tooth numbering" }).getByRole("button", { name: "Universal" })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: /^Tooth 30,/ }).click(); // FDI 46
  await page.getByLabel("M", { exact: true }).check();
  await page.getByLabel("O", { exact: true }).check();
  await page.getByLabel(/Note on the finding/).fill("Recurrent decay under the old filling");
  await page.getByRole("button", { name: "Caries", exact: true }).click();
  await expect(page.getByText("Recorded Caries on 30")).toBeVisible();
  await expect(page.getByText("Recurrent decay under the old filling")).toBeVisible();

  await page.locator("#code").selectOption("SR-301");
  await page.getByRole("button", { name: /^Plan filling/ }).click();
  await expect(page.getByText("Added SR-301 to the plan")).toBeVisible();
  const item = page.getByRole("region", { name: "Treatment plan" }).getByRole("listitem").filter({ hasText: "SR-301" }).first();
  await item.getByRole("button", { name: "Patient declined" }).click();
  await expect(page.getByText("Marked declined by the patient.")).toBeVisible();
  await item.getByRole("button", { name: "Reconsider" }).click();
  await expect(item.getByRole("button", { name: "Patient declined" })).toBeVisible();

  await page.getByText("Periodontal chart").click();
  await page.getByLabel("Tooth 3 B depth in mm").fill("6");
  await page.getByRole("button", { name: "Save perio chart" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
});

test("front desk records a payment, opens a statement, walks a visit through its steps and opens the recall list", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watch(page);
  await signIn(page, "Sam Okafor");
  await page.goto(patientHref);
  const billing = page.getByRole("region", { name: "Billing" });
  await billing.getByLabel("Amount received ($)").fill("25.00");
  await billing.getByRole("button", { name: "Record payment" }).click();
  await expect(page.getByText(/Payment recorded/)).toBeVisible();
  await expect(billing.getByText("Patient payment").first()).toBeVisible();
  await billing.getByRole("link", { name: "Printable statement" }).click();
  await expect(page.getByRole("heading", { name: "Statement" })).toBeVisible();
  await expect(page.getByText(/Amount due/)).toBeVisible();

  await page.goto(`/schedule?day=${today()}`);
  const flow = page.getByRole("region", { name: "Visit flow" });
  const first = flow.getByRole("listitem").filter({ has: page.getByRole("button", { name: "Confirm" }) }).first();
  const who = (await first.locator("span.font-medium").first().textContent())!;
  await first.getByRole("button", { name: "Confirm" }).click();
  await expect(flow.getByRole("listitem").filter({ hasText: who }).first().getByText("Confirmed")).toBeVisible();
  await page.getByRole("button", { name: "Week", exact: true }).click();
  await expect(page.getByRole("group", { name: "Week" })).toBeVisible();

  await page.goto("/schedule/recalls");
  await expect(page.getByRole("heading", { name: "Recall list" })).toBeVisible();
  await page.goto("/claims");
  await expect(page.getByRole("heading", { name: /Claims/ })).toBeVisible();
  await page.goto("/fees");
  await expect(page.getByRole("heading", { name: "Fee schedule" })).toBeVisible();
  expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
});

test("the lab board moves a case one stage and shows the new column", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, "Dana Whitfield");
  await page.goto("/cases");
  const card = page.locator("li").filter({ has: page.getByRole("button", { name: /Add to print queue|Start print|Print finished|Wash finished|Cure finished/ }) }).first();
  const stageBefore = await card.locator("xpath=ancestor::section[1]").getAttribute("aria-label");
  const name = (await card.locator("p.font-medium").first().textContent())!;
  await card.getByRole("button").last().click();
  await expect.poll(async () => page.locator("section").filter({ has: page.getByText(name, { exact: true }) }).first().getAttribute("aria-label"), { timeout: 15_000 }).not.toBe(stageBefore);
});

test.describe("first visit", () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test("shows the product tour once, and it can be closed", async ({ page }) => {
    await signIn(page, "Priya Raman");
    const tour = page.getByRole("dialog", { name: /Welcome to your practice/ });
    await expect(tour).toBeVisible();
    await tour.getByRole("button", { name: "Next" }).click();
    await expect(page.getByRole("dialog", { name: "Chart a visit" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});
