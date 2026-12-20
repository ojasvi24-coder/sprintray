import { expect, test, type Page } from "@playwright/test";

async function signIn(page: Page, name: string) {
  await page.goto("/login");
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

/** Opens the first case whose scan is the generated crown. */
async function openCrownCase(page: Page) {
  await page.goto("/cases");
  const hrefs = await page.locator('a[href^="/cases/"]').evaluateAll((as) => [...new Set(as.map((a) => a.getAttribute("href")!))]);
  for (const href of hrefs.slice(0, 12)) {
    await page.goto(href);
    const viewer = page.getByTestId("mesh-viewer");
    if (await viewer.count() && (await viewer.getAttribute("data-mesh")) === "/meshes/fixture-crown.glb") return href;
  }
  throw new Error("no case with the crown fixture among the first 12 cases");
}

/** Counts pixels in the WebGL canvas that differ from the dark background. */
const litPixels = (page: Page) => page.evaluate(() => {
  const src = document.querySelector<HTMLCanvasElement>('[data-testid="mesh-viewer"] canvas')!;
  const c = document.createElement("canvas"); c.width = src.width; c.height = src.height;
  const ctx = c.getContext("2d")!; ctx.drawImage(src, 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 13) > 12 || Math.abs(d[i + 1] - 13) > 12 || Math.abs(d[i + 2] - 13) > 12) n++;
  return { lit: n, total: c.width * c.height };
});

function watchConsole(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  return errors;
}

test("the crown fixture renders in the viewer with no console errors", async ({ page }) => {
  const errors = watchConsole(page);
  await signIn(page, "Priya Raman");
  await openCrownCase(page);
  const viewer = page.getByTestId("mesh-viewer");
  await expect(viewer).toHaveAttribute("data-state", "ready", { timeout: 20_000 });
  await expect(page.getByTestId("viewer-scan-problems")).toHaveCount(0); // a sound mesh passes the scan check
  const { lit, total } = await litPixels(page);
  expect(lit, `${lit} of ${total} pixels differ from the background`).toBeGreaterThan(total * 0.01);
  await page.locator('section[aria-label="Scan"]').screenshot({ path: "docs/screenshots/viewer-crown.png" });
  expect(errors).toEqual([]);
});

test("the broken-mesh fixture shows a clear scan-check error, not a blank", async ({ page }) => {
  await signIn(page, "Priya Raman");
  // Serve the broken fixture's bytes in place of the crown for this one page.
  const broken = await page.request.get("/meshes/fixture-broken.glb");
  expect(broken.ok()).toBe(true);
  await page.route("**/meshes/fixture-crown.glb", (route) => route.fulfill({ response: broken }));
  await openCrownCase(page);
  await expect(page.getByTestId("mesh-viewer")).toHaveAttribute("data-state", "ready", { timeout: 20_000 });
  const alert = page.getByTestId("viewer-scan-problems");
  await expect(alert).toBeVisible();
  await expect(alert).toContainText("Scan check found problems");
  await expect(alert).toContainText("holes");
  await expect(alert).toContainText("flipped");
  await expect(alert).toContainText("26 degenerate triangles");
  expect((await litPixels(page)).lit).toBeGreaterThan(0); // the mesh is still drawn under the message
  await page.locator('section[aria-label="Scan"]').screenshot({ path: "docs/screenshots/viewer-broken.png" });
});

test("a scan file that returns 404 is reported as a failed download, not as missing WebGL", async ({ page }) => {
  const errors = watchConsole(page);
  await signIn(page, "Priya Raman");
  await page.route("**/meshes/fixture-crown.glb", (route) => route.fulfill({ status: 404, body: "Not found" }));
  await openCrownCase(page);
  const viewer = page.getByTestId("mesh-viewer");
  await expect(viewer).toHaveAttribute("data-state", "error", { timeout: 20_000 });
  await expect(viewer.getByRole("alert")).toContainText("The scan file could not be loaded");
  await expect(viewer).not.toContainText("WebGL");
  expect(errors.some((e) => e.includes("MeshViewer failed (load)") && e.includes("HTTP 404"))).toBe(true); // the real cause is logged
});
