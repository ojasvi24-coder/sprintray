import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const WORK = path.join(HERE, "..", ".work");
export const BASE = (process.env.DEMO_URL || "http://localhost:3200").replace(/\/$/, "");
export const W = 1680, H = 945;
const OVERLAY = fs.readFileSync(path.join(HERE, "overlay.js"), "utf8");
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PACE = Number(process.env.DEMO_PACE || 0.6);
const pace = (ms) => Math.round(ms * PACE);
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export const ROLE_BUTTON = { dentist: /Dr\. Priya Raman/, hygienist: /Alex Rivera/, front: /Sam Okafor/, lab: /Dana Whitfield/, admin: /Jordan Lee/ };
let browser;
export async function getBrowser() { return (browser ??= await chromium.launch({ channel: process.env.DEMO_CHANNEL || "chrome", args: ["--hide-scrollbars"] })); }
export async function closeContexts() { for (const c of browser?.contexts() ?? []) { for (const p of c.pages()) await p.screenshot({ path: path.join(WORK, "fail-last.png") }).catch(() => {}); await c.close().catch(() => {}); } }
export async function closeBrowser() { await browser?.close(); browser = undefined; }

/** Signs in once per role through the real login buttons and keeps the cookies for later takes. */
export async function stateFor(role) {
  const file = path.join(WORK, `state-${role}.json`);
  if (fs.existsSync(file)) return file;
  const b = await getBrowser();
  const ctx = await b.newContext({ viewport: { width: W, height: H } });
  const p = await ctx.newPage();
  await p.goto(BASE + "/login");
  await p.getByRole("button", { name: ROLE_BUTTON[role] }).click();
  await p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 });
  await ctx.storageState({ path: file });
  await ctx.close();
  return file;
}
export const dropStates = () => { for (const f of fs.readdirSync(WORK)) if (f.startsWith("state-")) fs.unlinkSync(path.join(WORK, f)); };

/** A recorded take: a fresh context with video, the overlay injected, and helper methods that move like a person. */
export async function take(name, { role = "dentist", tour = false, fresh = false } = {}) {
  const b = await getBrowser();
  const dir = path.join(WORK, "raw", name);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, colorScheme: "dark", recordVideo: { dir, size: { width: W, height: H } }, storageState: fresh ? undefined : await stateFor(role) });
  await ctx.addInitScript(OVERLAY);
  if (!tour) await ctx.addInitScript(() => localStorage.setItem("sp_tour_done", "1"));
  const page = await ctx.newPage();
  const t0 = Date.now();
  let pos = [900, 500], navStart = null;
  page.on("framenavigated", (f) => { if (f === page.mainFrame()) navStart = Date.now(); });
  const t = {
    page, ctx, marks: {}, skips: [], ready: async () => {
      await page.waitForLoadState("domcontentloaded"); await page.waitForSelector("main, [role=main], h1", { timeout: 30000 });
      await page.waitForFunction(() => !document.querySelector(".skeleton, [aria-busy=true]"), null, { timeout: 30000 });
      await page.evaluate(() => document.fonts.ready); await sleep(350);
      // everything between the navigation starting and the page being ready is loading time: record it so the edit can cut it
      if (navStart != null) { const x = (navStart - t0) / 1000, y = (Date.now() - t0) / 1000 - 0.2; if (y - x > 0.3) t.skips.push([x, y]); navStart = null; }
    },
    goto: async (p) => { await page.goto(BASE + p, { waitUntil: "domcontentloaded" }); await t.ready(); },
    mark: (k) => { t.marks[k] = (Date.now() - t0) / 1000; },
    wait: (ms) => sleep(pace(ms)),
    move: async (x, y, ms = 900) => {
      ms = Math.max(280, pace(ms)); const [sx, sy] = pos; const n = Math.max(8, Math.round(ms / 16));
      const bow = Math.min(60, Math.hypot(x - sx, y - sy) / 8);
      for (let i = 1; i <= n; i++) { const e = ease(i / n); await page.mouse.move(sx + (x - sx) * e, sy + (y - sy) * e - Math.sin(e * Math.PI) * bow); await sleep(ms / n); }
      pos = [x, y];
    },
    box: async (loc) => { const l = loc.first(); await l.scrollIntoViewIfNeeded({ timeout: 8000 }).catch(async (e) => { await page.screenshot({ path: path.join(WORK, `fail-${name}.png`) }); throw new Error(`cannot find ${l}`); }); const r = await l.boundingBox(); if (!r) throw new Error("no box"); return r; },
    moveTo: async (loc, ms = 900) => { const r = await t.box(loc); await t.move(r.x + r.width / 2, r.y + r.height / 2, ms); return r; },
    click: async (loc, ms = 900) => { const r = await t.moveTo(loc, ms); await sleep(180); await page.mouse.down(); await sleep(70); await page.mouse.up(); await sleep(260); return r; },
    type: async (loc, text, delay = 55) => { await t.click(loc); await page.keyboard.type(text, { delay: Math.max(25, pace(delay)) }); },
    cap: async (label, text) => { await page.evaluate(([l, x]) => window.__srCaption?.(l, x), [label, text]); },
    hl: async (loc, arrow = false) => { const r = await t.box(loc); await page.evaluate(([r, a]) => window.__srHL?.({ x: r.x, y: r.y, w: r.width, h: r.height }, a), [r, arrow]); return r; },
    hlOff: async () => { await page.evaluate(() => window.__srHL?.(null)); },
    zoom: async (loc, s = 1.35, ms = 1000) => { const r = await t.box(loc); ms = Math.max(500, pace(ms)); await page.evaluate(([cx, cy, s, ms]) => window.__srZoom?.(cx, cy, s, ms), [r.x + r.width / 2, r.y + r.height / 2, s, ms]); await sleep(ms); return r; },
    zoomOff: async (ms = 800) => { ms = Math.max(450, pace(ms)); await page.evaluate((ms) => window.__srZoom?.(0, 0, 1, ms), ms); await sleep(ms); },
    shot: async (f) => page.screenshot({ path: path.join(WORK, f) }),
    finish: async () => { const vp = page.video(); await page.close(); await ctx.close(); const out = path.join(WORK, "raw", `${name}.webm`); await vp.saveAs(out); return { file: out, marks: t.marks, skips: t.skips, total: (Date.now() - t0) / 1000 }; },
  };
  return t;
}

/** Resets the demo data through the same endpoint the Reset demo data button uses, then forgets every saved sign-in. */
export async function resetDemo() {
  const b = await getBrowser();
  const ctx = await b.newContext({ storageState: await stateFor("admin") });
  const res = await ctx.request.post(BASE + "/api/v1/demo/reset", { timeout: 240000 });
  await ctx.close();
  if (!res.ok()) throw new Error(`reset failed: ${res.status()} ${await res.text()}`);
  dropStates();
  console.log("demo data reset");
}
