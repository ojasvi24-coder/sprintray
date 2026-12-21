// node capture.mjs [id ...]   records each named section (default: all) and writes .work/manifest.json
import fs from "node:fs";
import path from "node:path";
import { RUN } from "./sections.mjs";
import { WORK, closeBrowser, closeContexts, resetDemo } from "./lib.mjs";
import { SECTIONS } from "../script.mjs";

const mf = path.join(WORK, "manifest.json");
const manifest = fs.existsSync(mf) ? JSON.parse(fs.readFileSync(mf, "utf8")) : {};
const ids = process.argv.slice(2).length ? process.argv.slice(2) : SECTIONS.map((s) => s.id);
const failed = [];
if (!process.env.NO_RESET) await resetDemo();
for (const id of ids) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try { console.log(`[${id}] take ${attempt}`); manifest[id] = await RUN[id](); fs.writeFileSync(mf, JSON.stringify(manifest, null, 1)); break; }
    catch (e) { console.error(`[${id}] failed: ${String(e.message).split("\n")[0]}`); await closeContexts(); if (!process.env.NO_RESET) await resetDemo(); if (attempt === 2) failed.push(id); }
  }
}
await closeBrowser();
if (failed.length) { console.error("FAILED SECTIONS:", failed.join(", ")); process.exit(1); }
