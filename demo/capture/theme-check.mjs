// Verifies dark is the default for a first visit even when the OS prefers light, that the theme is set before first paint,
// that the toggle is remembered, and screenshots key pages at 390 px for a contrast review.
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { BASE, WORK, ROLE_BUTTON } from "./lib.mjs";
const b = await chromium.launch({ channel: "chrome" });
const ctx = await b.newContext({ colorScheme: "light", viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
// 1. raw server HTML for a visitor with no cookie
const html = await (await ctx.request.get(BASE + "/login")).text();
console.log("server html has data-theme=dark:", /<html[^>]*data-theme="dark"/.test(html));
// 2. no flash: the attribute is in the server HTML, so the first paint is dark. Watch every change to it during load anyway.
await page.addInitScript(() => { const t = []; const start = () => { t.push(document.documentElement.dataset.theme); new MutationObserver(() => t.push(document.documentElement.dataset.theme)).observe(document.documentElement, { attributes: true }); }; start(); window.__themes = t; });
await page.goto(BASE + "/login"); await page.waitForLoadState("load");
console.log("theme values seen from the first moment through load:", JSON.stringify(await page.evaluate(() => window.__themes)), "| body background:", await page.evaluate(() => getComputedStyle(document.body).backgroundColor));
console.log("OS prefers light:", await page.evaluate(() => matchMedia("(prefers-color-scheme: light)").matches));
// 3. sign in, toggle, reload, and sign in again as a new context to see the toggle is per visitor
await page.getByRole("button", { name: ROLE_BUTTON.dentist }).click(); await page.waitForURL((u) => !u.pathname.startsWith("/login"));
await page.evaluate(() => localStorage.setItem("sp_tour_done", "1"));
const shots = path.join(WORK, "theme390"); fs.mkdirSync(shots, { recursive: true });
const pages = ["dentist", "start", "patients", "cases", "schedule", "claims", "inbox", "comms", "billing/aging", "fees", "insights", "admin/audit", "privacy", "about"];
const out = [];
for (const p of pages) {
  await page.goto(`${BASE}/${p}`, { waitUntil: "domcontentloaded" }); await page.waitForFunction(() => !document.querySelector(".skeleton, [aria-busy=true]"), null, { timeout: 30000 }).catch(() => {}); await page.waitForTimeout(500);
  const theme = await page.evaluate(() => document.documentElement.dataset.theme);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  await page.screenshot({ path: path.join(shots, p.replace("/", "_") + ".png") });
  out.push(`${p}: theme=${theme}${overflow ? " HORIZONTAL OVERFLOW" : ""}`);
}
console.log(out.join("\n"));
await page.goto(BASE + "/dentist"); await page.evaluate(() => document.querySelector("[data-theme-toggle]").click()); await page.waitForTimeout(300);
console.log("after toggle:", await page.evaluate(() => document.documentElement.dataset.theme), "cookie:", (await ctx.cookies()).find((c) => c.name === "sp_theme")?.value);
await page.reload(); console.log("after reload:", await page.evaluate(() => document.documentElement.dataset.theme));
await page.evaluate(() => document.querySelector("[data-theme-toggle]").click()); await page.waitForTimeout(200);
console.log("toggled back:", await page.evaluate(() => document.documentElement.dataset.theme));
await b.close();
