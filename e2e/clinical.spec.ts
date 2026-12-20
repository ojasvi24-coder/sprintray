import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { TEST_DATABASE_URL } from "../test/db-url";

async function signIn(page: Page, name: string) {
  await page.goto("/login");
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}
async function openPatientWithRadiograph(page: Page) {
  await page.goto("/patients");
  const hrefs = await page.locator('a[href^="/patients/"]:not([href="/patients/new"])').evaluateAll((as) => [...new Set(as.map((a) => a.getAttribute("href")!))]);
  for (const h of hrefs.slice(0, 10)) { await page.goto(h); if (await page.getByTestId("radiograph").first().waitFor({ timeout: 4000 }).then(() => true, () => false)) return h; }
  throw new Error("no patient with a radiograph among the first 10");
}

test("dentist views a radiograph, measures it, builds a plan with an estimate, and signs an AI-drafted note", async ({ page }) => {
  await signIn(page, "Priya Raman");
  const href = await openPatientWithRadiograph(page);
  const patientId = href.split("/").pop()!;

  // Radiograph viewer: zoom, ruler, honest labeling.
  await expect(page.getByText(/no detector is installed/i)).toBeVisible();
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(page.getByText(/Zoom 140%/)).toBeVisible();
  await page.getByRole("button", { name: "Measure" }).click();
  const box = (await page.getByTestId("radiograph").boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.5);
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.5);
  await expect(page.getByText(/Ruler: \d+ px on the image \(uncalibrated/)).toBeVisible();
  await page.getByRole("button", { name: "Mark" }).click();
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.4);
  await expect(page.getByText("Clinician markup (demo)")).toBeVisible();
  await page.getByTestId("radiograph").scrollIntoViewIfNeeded();
  await page.screenshot({ path: "docs/screenshots/radiograph-viewer.png" });

  // Treatment plan with an insurance estimate.
  await page.getByRole("button", { name: /^Tooth 5,/ }).click(); // FDI 14 is Universal 5
  await page.getByRole("button", { name: "FDI" }).click();
  await page.getByRole("button", { name: /^Tooth 14,/  }).click();
  await page.locator("#code").selectOption("SR-401");
  await page.getByRole("button", { name: /^Plan crown, ceramic on 14/ }).click();
  await expect(page.getByText(/plan pays about/).first()).toBeVisible();

  // Note drafting: a draft, edited, then signed.
  const soap = page.getByRole("region", { name: "Note drafting" });
  await expect(soap.getByText("AI draft").first()).toBeVisible();
  await soap.getByLabel("Transcript").fill("Patient reports sensitivity to cold on the upper left. Exam shows a fractured cusp on tooth 14. Plan to recommend a crown and schedule next week.");
  await soap.getByRole("button", { name: "Draft SOAP" }).click();
  await expect(soap.getByLabel("subjective")).toHaveValue(/sensitivity to cold/);
  await expect(soap.getByLabel("assessment")).toHaveValue(""); // the draft wrote no assessment
  await expect(soap.getByText(/SR-401 Crown, ceramic/)).toBeVisible();
  await soap.getByRole("button", { name: "Sign and save note" }).click(); // empty assessment: refused
  await expect(soap.getByRole("alert")).toContainText("Assessment");
  await soap.getByLabel("assessment").fill("Fractured cusp, tooth 14, per clinician.");
  await page.screenshot({ path: "docs/screenshots/soap-draft.png", fullPage: true });
  await soap.getByRole("button", { name: "Sign and save note" }).click();
  await expect(page.getByText(/Note signed and saved/)).toBeVisible();

  const c = new pg.Client({ connectionString: TEST_DATABASE_URL }); await c.connect();
  try {
    const n = await c.query(`select body, "signedAt", "signedBy" from "ClinicalNote" where "patientId" = $1 order by "createdAt" desc limit 1`, [patientId]);
    expect(n.rows[0].body).toContain("A: Fractured cusp, tooth 14, per clinician.");
    expect(n.rows[0].signedAt).not.toBeNull();
    const a = await c.query(`select count(*)::int as n from "AuditLog" where action = 'draft' and entity = 'soap_note'`);
    expect(a.rows[0].n).toBeGreaterThan(0);
  } finally { await c.end(); }
});

test("the patient page with the viewer and note drafting has no axe violations", async ({ page }) => {
  await signIn(page, "Priya Raman");
  await openPatientWithRadiograph(page);
  await page.waitForTimeout(600);
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(r.violations.map((v) => `${v.id} (${v.nodes.length}): ${v.nodes[0]?.target.join(" ")}`)).toEqual([]);
});

test("a lab tech cannot reach the drafting route", async ({ page }) => {
  await signIn(page, "Dana Whitfield");
  const res = await page.request.post("/api/v1/clinical/soap", { data: { transcript: "Patient reports pain." } });
  expect(res.status()).toBe(403);
});
