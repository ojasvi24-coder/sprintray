// One function per section. Each records its own clip, so any one can be re-shot: node capture.mjs <id> [<id>...]
import { take, BASE, sleep, ROLE_BUTTON } from "./lib.mjs";
import { SECTIONS } from "../script.mjs";

const caps = (id) => SECTIONS.find((s) => s.id === id).caps;
const label = (id) => SECTIONS.find((s) => s.id === id).label;
/** Looks up a real patient link so ids survive a reseed. */
async function firstLink(t, path, re) { await t.goto(path); return t.page.locator(`main a[href*="${re}"]`).first().getAttribute("href"); }

export const RUN = {
  async start() {
    const t = await take("start", { fresh: true, tour: true });
    await t.page.goto(BASE + "/login", { waitUntil: "domcontentloaded" }); await t.ready();
    await t.page.getByRole("button", { name: ROLE_BUTTON.dentist }).click();
    await t.page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 });
    await t.ready();
    await t.mark("a");
    await t.cap(label("start"), "A short tour for every first visit");
    await t.wait(3200);
    const next = t.page.getByRole("button", { name: /next|continue/i }).first();
    if (await next.count()) { await t.click(next, 700); await t.wait(1200); }
    const close = t.page.getByRole("button", { name: /skip|close|got it|done|start/i }).first();
    if (await close.count()) await t.click(close, 700);
    await t.wait(400);
    await t.page.evaluate(() => localStorage.setItem("sp_tour_done", "1"));
    await t.page.getByRole("link", { name: "Start here" }).first().click();
    await t.page.waitForURL(/\/start/); await t.ready();
    await t.cap(label("start"), caps("start")[1]);
    const ring = t.page.getByText(/0\s*of\s*6|0\/6/).first();
    await t.hl(ring.locator("xpath=ancestor::*[self::div or self::section][2]"), false);
    await t.wait(2200); await t.hlOff();
    await t.moveTo(t.page.getByRole("link", { name: "Open the chart" }), 900); await t.wait(900);
    t.mark("b"); return t.finish();
  },

  async today() {
    const t = await take("today", { role: "dentist" });
    await t.goto("/dentist"); await t.wait(800);
    await t.mark("a");
    await t.cap(label("today"), caps("today")[0]);
    const para = t.page.getByText(/You have \d+ patients/).first().locator("xpath=ancestor::*[contains(@class,'rounded')][1]");
    await t.zoom(para, 1.25, 1000);
    await t.click(t.page.getByRole("button", { name: /Read aloud/ }), 800);
    await t.wait(2200); t.mark("slow0");
    await t.zoomOff(700);
    await t.cap(label("today"), caps("today")[1]);
    await t.click(t.page.locator("header button").last(), 900);
    await t.wait(500);
    await t.mark("switch");
    await t.click(t.page.locator("[data-switch-role]").filter({ hasText: "Sam Okafor" }), 700);
    await t.page.waitForURL(/front-desk/, { timeout: 30000 }); await t.ready();
    await t.wait(2200);
    t.mark("b"); return t.finish();
  },

  async patients() {
    const t = await take("patients", { role: "dentist" });
    await t.goto("/patients"); await t.mark("a");
    await t.cap(label("patients"), caps("patients")[0]);
    await t.click(t.page.getByRole("button", { name: /Search/ }).first(), 800);
    await t.page.keyboard.type("Gabriel Turner", { delay: 50 }); await t.page.getByText(/Patient, born/).first().waitFor({ timeout: 15000 }); await t.wait(700);
    await t.page.keyboard.press("Enter");
    await t.page.waitForURL(/\/patients\/\w+/); await t.ready();
    await t.cap(label("patients"), caps("patients")[1]);
    const chart = t.page.getByRole("heading", { name: /^Chart/ });
    await t.zoom(chart, 1.12, 900);
    await t.click(t.page.getByRole("button", { name: "FDI" }), 800); await t.wait(1100);
    await t.click(t.page.getByRole("button", { name: "Universal" }), 600); await t.wait(800);
    await t.zoomOff(600);
    await t.cap(label("patients"), caps("patients")[2]);
    await t.click(t.page.getByRole("button", { name: /^Tooth 14,/ }), 800);
    await t.moveTo(t.page.getByRole("button", { name: "Caries", exact: true }), 700); t.mark("slowA");
    await t.page.mouse.down(); await t.page.mouse.up(); await t.wait(1200); t.mark("slowB");
    await t.hl(t.page.getByRole("heading", { name: /Treatment plan/ }), true);
    await t.wait(1600); await t.hlOff();
    t.mark("b"); return t.finish();
  },

  async scribe() {
    const t = await take("scribe", { role: "dentist" });
    await t.goto("/start");
    const href = await t.page.locator('a[href*="/patients/"]').first().getAttribute("href");
    await t.goto(href.split("#")[0]);
    const note = t.page.getByRole("heading", { name: /Draft a note/ });
    await note.scrollIntoViewIfNeeded(); await t.wait(500);
    await t.mark("a");
    await t.cap(label("scribe"), caps("scribe")[0]);
    await t.zoom(note, 1.12, 900);
    await t.click(t.page.getByRole("button", { name: "Use a sample" }), 800);
    await t.wait(900);
    await t.click(t.page.getByRole("button", { name: "Draft SOAP" }), 800);
    await t.wait(1200);
    await t.cap(label("scribe"), caps("scribe")[1]);
    const flag = t.page.getByText(/Consent wording heard/).first();
    if (await flag.count()) await t.hl(flag, true);
    await t.wait(2400); await t.hlOff();
    const allergy = t.page.getByRole("button", { name: /Add penicillin/ });
    if (await allergy.count()) { await t.hl(allergy, true); await t.wait(1800); await t.hlOff(); }
    t.mark("b"); return t.finish();
  },

  async xray() {
    const t = await take("xray", { role: "dentist" });
    await t.goto("/start");
    const href = await t.page.locator('a[href*="/patients/"]').first().getAttribute("href");
    await t.goto(href.split("#")[0]);
    const head = t.page.getByRole("heading", { name: /^Radiograph/ });
    await head.scrollIntoViewIfNeeded(); await t.wait(500);
    await t.mark("a");
    await t.cap(label("xray"), caps("xray")[0]);
    await t.zoom(head, 1.12, 900);
    await t.click(t.page.getByRole("button", { name: "Simulated review areas" }), 900);
    await t.zoomOff(500);
    for (let i = 0; i < 8; i++) { await t.page.mouse.wheel(0, 70); await sleep(40); }
    await t.wait(2600);
    await t.zoomOff(700);
    // the claim with the attached sample X-ray
    await t.goto("/claims");
    const link = t.page.locator('main a[href^="/claims/"]').filter({ hasText: /Gena Skiles/ }).first();
    await t.click(link, 900); await t.page.waitForURL(/\/claims\/\w+/); await t.ready();
    await t.cap(label("xray"), caps("xray")[1]);
    const attach = t.page.getByRole("button", { name: /Attach sample X-ray/ });
    if (await attach.count()) { await t.click(attach, 800); await t.wait(1500); }
    await t.wait(900);
    t.mark("b"); return t.finish();
  },

  async scan3d() {
    const t = await take("scan3d", { role: "lab" });
    await t.goto("/cases");
    const links = t.page.locator('main a[href^="/cases/"]');
    const n = await links.count(); let found = false;
    for (let i = 0; i < Math.min(n, 12) && !found; i++) {
      const href = await links.nth(i).getAttribute("href");
      await t.goto(href);
      const v = t.page.locator('[data-testid="mesh-viewer"][data-mesh*="mesh_"]');
      if (await v.count()) { await t.page.waitForSelector('[data-testid="mesh-viewer"][data-state="ready"]', { timeout: 20000 }).catch(() => {}); found = true; }
    }
    if (!found) throw new Error("no case with a real scan");
    const view = t.page.locator('[data-testid="mesh-viewer"]').first();
    await view.scrollIntoViewIfNeeded(); await t.wait(600);
    await t.mark("a");
    await t.cap(label("scan3d"), caps("scan3d")[0]);
    await t.zoom(view, 1.18, 900); await t.wait(900);
    await t.cap(label("scan3d"), caps("scan3d")[1]);
    const b = await view.boundingBox(), cx = b.x + b.width / 2, cy = b.y + b.height / 2;
    await t.move(cx, cy, 700);
    t.mark("slowA");
    await t.page.mouse.down();
    for (let i = 0; i <= 40; i++) { const k = i / 40, e = k * k * (3 - 2 * k); await t.page.mouse.move(cx - 220 + 440 * e, cy + 20 * Math.sin(k * 6)); await sleep(30); }
    await t.page.mouse.up(); t.mark("slowB");
    await t.wait(300);
    await t.page.mouse.down();
    for (let i = 0; i <= 30; i++) { const k = i / 30, e = k * k * (3 - 2 * k); await t.page.mouse.move(cx + 40, cy - 90 + 170 * e); await sleep(30); }
    await t.page.mouse.up(); await t.wait(300);
    for (let i = 0; i < 6; i++) { await t.page.mouse.wheel(0, -120); await sleep(70); }
    await t.wait(1100);
    for (let i = 0; i < 6; i++) { await t.page.mouse.wheel(0, 120); await sleep(70); }
    await t.page.mouse.down();
    for (let i = 0; i <= 50; i++) { const k = i / 50, e = k * k * (3 - 2 * k); await t.page.mouse.move(cx + 200 - 400 * e, cy + 40 - 80 * e); await sleep(35); }
    await t.page.mouse.up(); await t.wait(900);
    await t.wait(500);
    await t.zoomOff(600);
    await t.cap(label("scan3d"), caps("scan3d")[2]);
    const prep = t.page.getByText(/print prep|Print preparation|Print prep/i).first();
    if (await prep.count()) { await t.hl(prep.locator("xpath=ancestor::*[self::section or self::div][1]"), false); await t.wait(1800); await t.hlOff(); }
    await t.wait(600);
    t.mark("b"); return t.finish();
  },

  async cases() {
    const t = await take("cases", { role: "lab" });
    await t.goto("/cases"); await t.mark("a");
    await t.cap(label("cases"), caps("cases")[0]);
    const stages = t.page.locator('a[href^="#stage-"]').first().locator("xpath=ancestor::*[self::nav or self::ol or self::ul or self::div][1]");
    await t.hl(stages, false); await t.wait(1800); await t.hlOff();
    const od = t.page.getByText(/Overdue by/).first();
    if (await od.count()) { await t.cap(label("cases"), caps("cases")[1]); await t.hl(od, true); await t.wait(1600); await t.hlOff(); }
    await t.cap(label("cases"), caps("cases")[3]);
    const del = t.page.getByRole("button", { name: /Mark delivered/ }).first();
    await t.moveTo(del, 900); t.mark("slowA");
    await t.click(del, 300); await t.wait(1800); t.mark("slowB");
    await t.wait(900);
    const vk = t.page.locator('main a[href^="/cases/"]').filter({ hasText: /Vallie Kling/ }).first();
    await t.moveTo(vk, 900); await t.wait(300); await vk.click();
    await t.page.waitForURL(/\/cases\/\w+/); await t.ready();
    await t.cap(label("cases"), caps("cases")[2]);
    const eta = t.page.getByRole("heading", { name: /Predicted ready time/ });
    if (await eta.count()) { await t.hl(eta, true); await t.wait(1500); await t.hlOff(); }
    await t.cap(label("cases"), caps("cases")[3]);
    const cm = t.page.getByRole("heading", { name: /Claim and material/ });
    await t.hl(cm, true); await t.wait(2200); await t.hlOff();
    t.mark("b"); return t.finish();
  },

  async schedule() {
    const t = await take("schedule", { role: "front" });
    await t.goto("/schedule"); await t.mark("a");
    await t.cap(label("schedule"), caps("schedule")[0]);
    await t.wait(1600);
    await t.click(t.page.getByRole("link", { name: "Book a visit" }), 900);
    await t.page.waitForURL(/schedule\/new/); await t.ready();
    await t.click(t.page.locator("main li button, main li a").first(), 800);
    await t.page.waitForURL(/patient=/); await t.ready();
    // three business days ahead, a time that is already taken
    const d = new Date(); d.setDate(d.getDate() + 3); while ([0, 6].includes(d.getDay())) d.setDate(d.getDate() + 1);
    const mdy = `${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}${d.getFullYear()}`;
    await t.cap(label("schedule"), caps("schedule")[1]);
    await t.hl(t.page.getByLabel(/^Provider/), false); await t.wait(700); await t.hl(t.page.getByLabel(/^Chair/), false); await t.wait(700); await t.hlOff();
    await t.click(t.page.getByLabel(/^Date/), 600); await t.page.keyboard.type(mdy, { delay: 40 });
    await t.click(t.page.getByLabel(/Start time/i), 600); await t.page.keyboard.type("0900AM", { delay: 40 });
    await t.page.getByLabel(/Length/i).selectOption({ label: "30 minutes" });
    await t.click(t.page.getByRole("button", { name: "Book visit" }), 700);
    const msg = t.page.getByText(/Next free slot/).first(); await msg.waitFor({ timeout: 15000 });
    await t.cap(label("schedule"), caps("schedule")[2]);
    await t.hl(msg, false); await t.wait(1800); await t.hlOff();
    await t.moveTo(t.page.getByRole("button", { name: /instead/ }), 700); await t.wait(600);
    t.mark("b"); return t.finish();
  },

  async ai() {
    const t = await take("ai", { role: "front" });
    await t.goto("/front-desk"); await t.mark("a");
    await t.cap(label("ai"), caps("ai")[0]);
    await t.click(t.page.getByRole("button", { name: /Search/ }).first(), 900);
    await t.page.keyboard.type("book Marisol Iyer tomorrow morning", { delay: 55 });
    await t.wait(1800);
    await t.cap(label("ai"), caps("ai")[1]);
    const card = t.page.getByText(/Not done yet/i).first();
    await t.hl(card.locator("xpath=ancestor::*[self::div or self::section][1]"), false);
    await t.wait(1800); await t.hlOff();
    await t.moveTo(t.page.getByRole("button", { name: "Approve" }), 800); await t.wait(500);
    await t.page.keyboard.press("Escape"); await t.wait(500);
    await t.cap(label("ai"), caps("ai")[2]);
    await t.click(t.page.getByRole("button", { name: /^Copilot/ }), 800);
    await t.page.keyboard.type("Find gaps tomorrow and who to recall", { delay: 45 });
    await t.page.keyboard.press("Enter");
    await t.wait(3800);
    const ask = async (q, capIdx, hold) => {
      await t.cap(label("ai"), caps("ai")[capIdx]);
      await t.page.locator("#copilot-input").click();
      await t.page.keyboard.type(q, { delay: 35 }); await t.page.keyboard.press("Enter");
      await t.wait(hold);
    };
    await ask("Who owes the most money?", 3, 3600);
    await ask("What is our cancellation policy?", 4, 3800);
    await ask("Draft a reminder for Marisol Iyer", 5, 3800);
    const appr = t.page.getByRole("button", { name: "Approve" }).last();
    if (await appr.count()) { await t.moveTo(appr, 800); await t.wait(700); }
    t.mark("b"); return t.finish();
  },

  async messages() {
    const t = await take("messages", { role: "front" });
    await t.goto("/inbox"); await t.mark("a");
    await t.cap(label("messages"), caps("messages")[0]);
    await t.wait(1600);
    const box = t.page.getByPlaceholder("Write a short, plain reply").first();
    await t.cap(label("messages"), caps("messages")[1]);
    await t.hl(box, false); await t.wait(1400); await t.hlOff();
    await t.goto("/comms");
    await t.hl(t.page.getByRole("heading", { name: "Messages" }), false); await t.wait(500); await t.hlOff();
    await t.moveTo(t.page.getByRole("button", { name: /Send \(simulated\)/ }).first(), 900); await t.wait(1500);
    t.mark("b"); return t.finish();
  },

  async explain() {
    const t = await take("explain", { role: "dentist" });
    await t.goto("/start");
    const href = (await t.page.locator('a[href*="/patients/"]').first().getAttribute("href")).split("#")[0];
    await t.goto(href + "/explain"); await t.mark("a");
    await t.cap(label("explain"), caps("explain")[0]);
    await t.wait(2200);
    const pick = async (n) => { const b = t.page.getByRole("button", { name: n }).or(t.page.getByRole("radio", { name: n })).first(); await t.click(b, 800); };
    await t.cap(label("explain"), caps("explain")[1]); await pick(/Español|Spanish/i).catch(() => {}); await t.wait(2200);
    await t.cap(label("explain"), caps("explain")[2]); await pick(/हिन्दी|Hindi/i).catch(() => {}); await t.wait(2600);
    t.mark("b"); return t.finish();
  },

  async claims() {
    const t = await take("claims", { role: "admin" });
    await t.goto("/claims"); await t.mark("a");
    await t.cap(label("claims"), caps("claims")[0]);
    await t.click(t.page.locator('main a[href^="/claims/"]').filter({ hasText: /Gena Skiles/ }).first(), 900);
    await t.page.waitForURL(/\/claims\/\w+/); await t.ready();
    await t.hl(t.page.getByRole("heading", { name: "Denial risk" }), true); await t.wait(1600); await t.hlOff();
    await t.cap(label("claims"), caps("claims")[1]);
    const fix = t.page.getByRole("button", { name: /Fix all/ });
    if (await fix.count()) {
      await t.moveTo(fix, 900); t.mark("slowA"); await t.page.mouse.down(); await t.page.mouse.up(); await t.wait(1000); t.mark("slowB");
      const draftIt = t.page.getByRole("button", { name: /Draft the narrative/ });
      if (await draftIt.count()) { await t.click(draftIt, 800); await t.wait(1200); }
    }
    // pay a sent claim and watch it flip
    await t.goto("/claims");
    await t.click(t.page.locator('main a[href^="/claims/"]').filter({ hasText: /Guadalupe Torp/ }).first(), 900);
    await t.page.waitForURL(/\/claims\/\w+/); await t.ready();
    await t.cap(label("claims"), caps("claims")[2]);
    const pay = t.page.getByRole("button", { name: /Post payment and mark paid/ });
    const amt = t.page.getByLabel(/Amount the carrier paid/i);
    await t.type(amt, "620.00", 80); await t.wait(500);
    await t.moveTo(pay, 900); t.mark("slow2A"); await t.page.mouse.down(); await t.page.mouse.up(); await t.wait(1600); t.mark("slow2B"); await t.wait(1200);
    await t.hl(t.page.getByText(/^Paid$/).first(), true).catch(() => {}); await t.wait(1400); await t.hlOff();
    t.mark("b"); return t.finish();
  },

  async money() {
    const t = await take("money", { role: "admin" });
    // make sure the claim payment exists (the claims section posts it too), so this section does not depend on run order
    await t.goto("/claims");
    await t.page.locator('main a[href^="/claims/"]').filter({ hasText: /Guadalupe Torp/ }).first().click();
    await t.page.waitForURL(/\/claims\/\w+/); await t.ready();
    const payBtn = t.page.getByRole("button", { name: /Post payment and mark paid/ });
    if (await payBtn.count()) { await t.page.getByLabel(/Amount the carrier paid/i).fill("620.00"); await payBtn.click(); await t.page.getByText(/Insurance paid/i).first().waitFor({ timeout: 20000 }); }
    await t.goto("/dentist");
    await t.mark("a");
    await t.cap(label("money"), caps("money")[0]);
    await t.click(t.page.getByRole("button", { name: /Search/ }).first(), 800);
    await t.page.keyboard.type("Guadalupe Torp", { delay: 50 }); await t.page.getByText(/Patient, born/).first().waitFor({ timeout: 15000 }); await t.wait(500);
    await t.page.keyboard.press("Enter");
    await t.page.waitForURL(/\/patients\/\w+/); await t.ready();
    const bill = t.page.getByRole("heading", { name: /^Billing/ });
    await bill.scrollIntoViewIfNeeded(); await t.hl(bill, false); await t.wait(1800); await t.hlOff();
    await t.goto("/fees"); await t.cap(label("money"), caps("money")[1]); await t.wait(1500);
    await t.goto("/billing/aging"); await t.cap(label("money"), caps("money")[2]);
    await t.type(t.page.getByPlaceholder(/Name/i).or(t.page.getByLabel(/Name/i)).first(), "Iyer", 60); await t.wait(900);
    await t.page.getByPlaceholder(/Name/i).or(t.page.getByLabel(/Name/i)).first().fill("");
    await t.page.getByRole("combobox").first().selectOption({ index: 4 }).catch(() => {}); await t.wait(900);
    await t.moveTo(t.page.getByRole("button", { name: "Export CSV" }), 800); await t.wait(700);
    t.mark("b"); return t.finish();
  },

  async insights() {
    const t = await take("insights", { role: "admin" });
    await t.goto("/insights"); await t.mark("a");
    await t.cap(label("insights"), caps("insights")[0]);
    await t.wait(1800);
    await t.zoom(t.page.getByRole("heading", { name: "Production" }), 1.18, 1000); await t.wait(1400);
    await t.zoomOff(700);
    await t.cap(label("insights"), caps("insights")[1]);
    await t.zoom(t.page.getByRole("heading", { name: "No-show rate" }), 1.18, 1000); await t.wait(1600);
    t.mark("b"); return t.finish();
  },

  async trust() {
    const t = await take("trust", { role: "admin" });
    await t.goto("/admin/audit"); await t.mark("a");
    await t.cap(label("trust"), caps("trust")[0]);
    await t.zoom(t.page.getByRole("heading", { name: "Audit log" }), 1.08, 900); await t.wait(1800); await t.zoomOff(600);
    await t.cap(label("trust"), caps("trust")[1]);
    for (const [role, path] of [["hygienist", "/dentist"], ["lab", "/lab"]]) {
      await t.click(t.page.locator("header button").last(), 800);
      await t.click(t.page.locator("[data-switch-role]").filter({ hasText: ROLE_NAME[role] }), 600);
      await t.page.waitForURL((u) => u.pathname.startsWith(path), { timeout: 30000 }); await t.ready(); await t.wait(1100);
    }
    await t.click(t.page.locator("header button").last(), 800);
    await t.click(t.page.locator("[data-switch-role]").filter({ hasText: "Jordan Lee" }), 600);
    await t.page.waitForURL(/manager/, { timeout: 30000 }); await t.ready(); await t.wait(900);
    await t.cap(label("trust"), caps("trust")[2]);
    await t.goto("/privacy"); await t.wait(2400);
    t.mark("b"); return t.finish();
  },

  async speed() {
    const t = await take("speed", { role: "dentist" });
    await t.goto("/dentist"); await t.mark("a");
    await t.cap(label("speed"), caps("speed")[0]);
    const times = [];
    for (const [name, path] of [["Patients", "patients"], ["Cases", "cases"], ["Schedule", "schedule"], ["Claims", "claims"]]) {
      const link = t.page.getByRole("link", { name, exact: true }).first();
      await t.moveTo(link, 500); await t.wait(150);
      const t0 = Date.now(); await t.page.mouse.down(); await t.page.mouse.up();
      await t.page.waitForURL(new RegExp(path)); await t.page.waitForFunction(() => document.querySelector("h1") && !document.querySelector(".skeleton, [aria-busy=true]"));
      const ms = Date.now() - t0; times.push([name, ms]); await t.ready();
      await t.page.evaluate(([n, m]) => { window.__srCaption?.("Measured on this screen", `${n} opened in ${m} ms`); }, [name, ms]);
      await t.wait(1200);
    }
    await t.cap(label("speed"), caps("speed")[1]);
    await t.wait(900);
    t.marks.times = times;
    t.mark("b"); return t.finish();
  },
};
const ROLE_NAME = { hygienist: "Alex Rivera", lab: "Dana Whitfield" };
