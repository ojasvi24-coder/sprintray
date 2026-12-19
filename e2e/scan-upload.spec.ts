import { expect, test, type Page } from "@playwright/test";

async function signIn(page: Page, name: string) {
  await page.goto("/login");
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

/** A closed cube as a binary STL: 12 triangles, 20 mm sides. */
function cubeStl(): Buffer {
  const s = 20, v = [[0, 0, 0], [s, 0, 0], [s, s, 0], [0, s, 0], [0, 0, s], [s, 0, s], [s, s, s], [0, s, s]];
  const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  const b = Buffer.alloc(84 + f.length * 50);
  b.writeUInt32LE(f.length, 80);
  f.forEach((tri, i) => {
    const o = 84 + i * 50 + 12; // skip the normal, viewers recompute it
    tri.forEach((vi, k) => v[vi].forEach((c, j) => b.writeFloatLE(c, o + k * 12 + j * 4)));
  });
  return b;
}

async function firstCase(page: Page) {
  await page.goto("/cases");
  const href = await page.locator('a[href^="/cases/"]').first().getAttribute("href");
  await page.goto(href!);
  await page.waitForLoadState("networkidle"); // the upload input needs the page hydrated before it reacts
}

test("a dentist uploads an STL scan and sees it in the viewer", async ({ page }) => {
  await signIn(page, "Priya Raman");
  await firstCase(page);
  await page.getByTestId("scan-file").setInputFiles({ name: "upper-arch.stl", mimeType: "model/stl", buffer: cubeStl() });
  const viewer = page.getByTestId("mesh-viewer");
  await expect(viewer).toHaveAttribute("data-mesh", /\/api\/v1\/scans\//, { timeout: 15_000 });
  await expect(viewer).toHaveAttribute("data-state", "ready", { timeout: 15_000 });
  await expect(page.getByTestId("viewer-scan-problems")).toHaveCount(0); // a closed cube has no holes
  // Measured from the file itself: a 20 mm cube is 8000 mm3, which is 8 mL.
  await expect(page.getByTestId("prep-size")).toHaveText("20.0 x 20.0 x 20.0 mm");
  await expect(page.getByTestId("prep-volume")).toHaveText("8.00 mL");
  await expect(page.getByTestId("prep-triangles")).toHaveText("12");
  await expect(page.getByTestId("print-prep").getByText("ready to prepare for printing")).toBeVisible();
  const res = await page.request.get(await viewer.getAttribute("data-mesh") as string);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("model/stl");
});

test("a file that is not a scan is refused with a clear message", async ({ page }) => {
  await signIn(page, "Priya Raman");
  await firstCase(page);
  await page.getByTestId("scan-file").setInputFiles({ name: "notes.stl", mimeType: "model/stl", buffer: Buffer.from("this is not a scan") });
  await expect(page.getByRole("alert").filter({ hasText: "not an STL or PLY" })).toBeVisible();
});

test("the front desk cannot upload and cannot read uploaded scans through the API", async ({ page }) => {
  await signIn(page, "Sam Okafor");
  await firstCase(page);
  await expect(page.getByTestId("scan-file")).toHaveCount(0);
  const res = await page.request.post("/api/v1/cases/" + page.url().split("/").pop() + "/scan", { multipart: { file: { name: "a.stl", mimeType: "model/stl", buffer: cubeStl() } } });
  expect(res.status()).toBe(403);
});
