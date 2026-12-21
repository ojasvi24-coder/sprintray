// node make.mjs [all|capture|build]   all = reset demo data, record every section, then edit both cuts
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { chromium } from "@playwright/test";
import { SECTIONS, CHIPS, MONTAGE, HOOK } from "./script.mjs";

const require = createRequire(import.meta.url);
const FF = require("ffmpeg-static");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const WORK = path.join(HERE, ".work"), OUT = path.join(HERE, "out");
const STAGE = path.join(WORK, "stage"), AUD = path.join(WORK, "audio"), SEG = path.join(WORK, "seg");
const LIVE_URL = process.env.DEMO_PUBLIC_URL || "https://sprintray.vercel.app";
for (const d of [WORK, OUT, STAGE, AUD, SEG]) fs.mkdirSync(d, { recursive: true });
const BEAT = 0.625, X = BEAT; // 96 BPM; every transition is one beat long and every segment is a whole number of beats
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ff = (args) => { const r = spawnSync(FF, ["-y", "-hide_banner", "-loglevel", "error", ...args], { encoding: "utf8", maxBuffer: 1 << 28 }); if (r.status !== 0) throw new Error("ffmpeg failed: " + r.stderr.slice(-1500)); };
const dur = (f) => { const r = spawnSync(FF, ["-hide_banner", "-i", f], { encoding: "utf8" }); const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(r.stderr); return +m[1] * 3600 + +m[2] * 60 + +m[3]; };
const beats = (s) => Math.ceil(s / BEAT - 1e-6) * BEAT;
const q = (p) => p.replace(/\\/g, "/");

// ---- stage pages (intro, outro, montage, frames) -------------------------------------------------------------------------
function fontUrl() {
  const dir = path.join(HERE, "..", ".next", "static", "media");
  const f = fs.readdirSync(dir).filter((n) => n.endsWith(".woff2")).map((n) => ({ n, s: fs.statSync(path.join(dir, n)).size })).sort((a, b) => b.s - a.s)[0];
  return pathToFileURL(path.join(dir, f.n)).href;
}
function prepStage() {
  const font = fontUrl();
  for (const n of ["common.css", "intro.html", "outro.html", "montage.html", "frame.html", "vert.html"]) fs.writeFileSync(path.join(STAGE, n), fs.readFileSync(path.join(HERE, "stage", n), "utf8").replaceAll("FONT_URL", font));
}
const pageUrl = (n, qs = "") => pathToFileURL(path.join(STAGE, n)).href + qs;

async function recordStage(name, html, qs, seconds) {
  const b = await chromium.launch({ channel: "chrome", args: ["--allow-file-access-from-files", "--autoplay-policy=no-user-gesture-required"] });
  const dir = path.join(WORK, "raw", "stage-" + name); fs.rmSync(dir, { recursive: true, force: true });
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, recordVideo: { dir, size: { width: 1920, height: 1080 } } });
  const page = await ctx.newPage(); const t0 = Date.now();
  await page.goto(pageUrl(html, qs)); await page.waitForFunction(() => window.__ready === true); await page.evaluate(() => document.fonts.ready);
  const mark = (Date.now() - t0) / 1000; await sleep((seconds + 0.4) * 1000);
  const v = page.video(); await page.close(); await ctx.close(); const raw = path.join(dir, name + ".webm"); await v.saveAs(raw); await b.close();
  const out = path.join(SEG, name + ".mp4");
  ff(["-ss", String(mark + 0.1), "-t", String(seconds), "-i", raw, "-vf", "fps=30,scale=1920:1080,format=yuv420p", "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-an", out]);
  return out;
}

async function renderFrames() {
  const b = await chromium.launch({ channel: "chrome" });
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  for (const s of SECTIONS) {
    await page.goto(pageUrl("frame.html", `?chip=${encodeURIComponent(s.chip)}&label=${encodeURIComponent(s.label)}`)); await page.waitForFunction(() => window.__ready === true);
    await page.screenshot({ path: path.join(STAGE, `frame-${s.id}.png`), omitBackground: true });
  }
  await page.goto(pageUrl("vert.html")); await page.waitForFunction(() => window.__ready === true);
  await page.setViewportSize({ width: 1080, height: 1920 });
  await page.screenshot({ path: path.join(STAGE, "vert.png"), omitBackground: true });
  await b.close();
}

const VOICE = process.env.DEMO_VOICE || 'en-US-AvaNeural', VOICE_RATE = process.env.DEMO_VOICE_RATE || '+17%', VOICE_PITCH = process.env.DEMO_VOICE_PITCH || '+2Hz';
// ---- narration (Microsoft neural voice via edge-tts; falls back to the local Windows voice) ---------------------------------------------------------------------------
function narrate() {
  const out = {};
  for (const s of SECTIONS) {
    const txt = path.join(AUD, s.id + ".txt"), wav = path.join(AUD, s.id + ".wav");
    fs.writeFileSync(txt, s.say, "utf8");
    if (!fs.existsSync(wav) || fs.statSync(wav).mtimeMs < fs.statSync(path.join(HERE, "script.mjs")).mtimeMs) {
      const mp3 = wav.replace(/\.wav$/, ".mp3");
      let r = spawnSync("python", [path.join(HERE, "stage", "etts.py"), txt, mp3, VOICE, VOICE_RATE, VOICE_PITCH], { encoding: "utf8" });
      if (r.status === 0 && fs.existsSync(mp3)) ff(["-i", mp3, "-ar", "48000", "-ac", "1", wav]);
      else { console.log("  neural voice unavailable, using the local Windows voice: " + (r.stderr || "").split("\n").slice(-2, -1)); r = spawnSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(HERE, "stage", "tts.ps1"), "-TextFile", txt, "-Out", wav, "-Rate", "2"], { encoding: "utf8" }); }
      if (!fs.existsSync(wav)) throw new Error("narration failed for " + s.id + ": " + r.stderr);
    }
    out[s.id] = { wav, sec: dur(wav) };
  }
  return out;
}

// ---- section composite: recording inside the device frame, retimed to the narration and to the beat ----------------------------
function composeSection(s, man, narr) {
  const m = man.marks, a = m.a, b = m.b, raw = path.join(WORK, "raw", s.id + ".webm");
  const T = beats(narr.sec + 0.7 + 0.4 + X); // transition in (X) + lead-in 0.7 + narration + tail, then out transition
  const slows = [["slowA", "slowB"], ["slow2A", "slow2B"]].filter(([x, y]) => m[x] != null && m[y] != null && m[y] > m[x]).map(([x, y]) => ({ x: m[x], y: m[y], slow: true }));
  const skips = (man.skips || []).filter(([x, y]) => x >= a && y <= b && !slows.some((w) => x < w.y && y > w.x)).map(([x, y]) => ({ x, y, slow: false }));
  const wins = [...slows, ...skips].sort((p, q) => p.x - q.x);
  const SLOW = 2; // slow-mo plays at half speed
  const plan = []; let cur = a;
  for (const w of wins) { if (w.x > cur) plan.push({ x: cur, y: w.x, slow: false }); if (w.slow) plan.push(w); cur = Math.max(cur, w.y); }
  if (b > cur) plan.push({ x: cur, y: b, slow: false });
  const slowLen = plan.filter((p) => p.slow).reduce((t, p) => t + (p.y - p.x), 0), normLen = plan.filter((p) => !p.slow).reduce((t, p) => t + (p.y - p.x), 0);
  let T2 = T; const need = beats(normLen / 1.8 + slowLen * SLOW + 0.5); if (need > T2) { console.log(`  ${s.id}: stretching ${T2}s to ${need}s so nothing is cut off`); T2 = need; }
  let f = normLen / Math.max(1, T2 - slowLen * SLOW); if (!(f > 0)) f = 1.8; f = Math.min(1.8, Math.max(1, f));
  const segs = []; let fc = "";
  plan.forEach((p, i) => { const k = p.slow ? SLOW : 1 / f; fc += `[0:v]trim=start=${p.x}:end=${p.y},setpts=(PTS-STARTPTS)*${k.toFixed(4)},fps=30[s${i}];`; segs.push(`[s${i}]`); });
  fc += `${segs.join("")}concat=n=${segs.length}:v=1:a=0,scale=1680:945,tpad=stop_mode=clone:stop_duration=30[clip];`;
  fc += `[1:v][clip]overlay=120:104:shortest=0[bg];[bg][2:v]overlay=0:0[out]`;
  const out = path.join(SEG, s.id + ".mp4");
  ff(["-i", raw, "-f", "lavfi", "-i", "color=c=black:s=1920x1080:r=30", "-loop", "1", "-framerate", "30", "-i", path.join(STAGE, `frame-${s.id}.png`), "-filter_complex", fc, "-map", "[out]", "-t", String(T2), "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-pix_fmt", "yuv420p", "-r", "30", "-an", out]);
  return { file: out, sec: T2, speed: f };
}

// ---- music: generated here, so no third party audio is used --------------------------------------------------------------------
function makeMusic(seconds) {
  const out = path.join(AUD, "music.wav"); const total = Math.ceil(seconds + 3);
  const chords = [[110, 130.81, 164.81, 220], [87.31, 130.81, 174.61, 261.63], [130.81, 164.81, 196, 261.63], [98, 146.83, 196, 293.66]]; // Am F C G, 5 s each = 8 beats
  const chunk = 8 * BEAT; const n = Math.ceil(total / chunk);
  const inputs = [], labels = [];
  for (let i = 0; i < n; i++) {
    const [r, t3, t5, t8] = chords[i % 4];
    const pad = [r, t3, t5].map((f) => `sin(2*PI*${f}*t)+sin(2*PI*${f * 1.004}*t)`).join("+");
    const ix = `mod(floor(t/${BEAT / 2}),4)`;
    const arp = `if(lt(${ix},1),${t8 * 2},if(lt(${ix},2),${t5 * 2},if(lt(${ix},3),${t3 * 4},${t5 * 2})))`;
    inputs.push("-f", "lavfi", "-i", `aevalsrc='0.035*(${pad})*(0.75+0.25*sin(2*PI*0.2*t))+0.05*sin(2*PI*(${arp})*t)*exp(-7*mod(t,${BEAT / 2}))':d=${chunk}:s=44100:c=stereo`);
    labels.push(`[${i}:a]afade=t=in:d=0.25,afade=t=out:st=${chunk - 0.25}:d=0.25[p${i}]`);
  }
  const chain = labels.map((l) => l).join(";") + ";" + labels.map((_, i) => `[p${i}]`).join("") + `concat=n=${n}:v=0:a=1,lowpass=f=3800[pads]`;
  const drums = `aevalsrc='0.55*sin(2*PI*(48+70*exp(-28*mod(t,${BEAT})))*mod(t,${BEAT}))*exp(-9*mod(t,${BEAT}))+0.07*(random(0)*2-1)*exp(-50*mod(t+${BEAT / 2},${BEAT}))':d=${n * chunk}:s=44100:c=stereo`;
  ff([...inputs, "-f", "lavfi", "-i", drums, "-filter_complex", `${chain};[${n}:a]lowpass=f=5000[dr];[pads][dr]amix=inputs=2:normalize=0:weights=1 0.9,volume=0.9,alimiter=limit=0.9[m]`, "-map", "[m]", "-t", String(total), "-ar", "44100", out]);
  return out;
}

// ---- assemble ----------------------------------------------------------------------------------------------------------------
const XF = ["fade", "slideleft", "wipeleft", "fade", "slideup", "smoothleft", "fade", "wiperight"];
function assemble(parts, voices, music, outFile, { fadeOutAt } = {}) {
  const n = parts.length; let fc = "", last = "[0:v]"; let acc = parts[0].sec;
  const starts = [0];
  for (let i = 1; i < n; i++) {
    const off = acc - X; fc += `${last}[${i}:v]xfade=transition=${XF[(i - 1) % XF.length]}:duration=${X}:offset=${off.toFixed(3)}[v${i}];`; last = `[v${i}]`; starts.push(off); acc = off + parts[i].sec;
  }
  const total = acc; const ins = parts.flatMap((p) => ["-i", p.file]);
  let ai = n; const vo = [];
  voices.forEach((v) => { const idx = ai++; ins.push("-i", v.wav); const ms = Math.round((starts[v.part] + 0.7 + X) * 1000); fc += `[${idx}:a]adelay=${ms}|${ms},apad[va${idx}];`; vo.push(`[va${idx}]`); });
  const mi = ai++; ins.push("-i", music);
  if (vo.length) {
    fc += `${vo.join("")}amix=inputs=${vo.length}:normalize=0:duration=longest,volume=1.4,asplit=2[vbus][vsc];`;
    fc += `[${mi}:a]atrim=0:${total.toFixed(2)},volume=0.55[mus];[mus][vsc]sidechaincompress=threshold=0.02:ratio=10:attack=15:release=500:makeup=1[duck];[duck][vbus]amix=inputs=2:normalize=0:duration=first[mix];`;
  } else fc += `[${mi}:a]atrim=0:${total.toFixed(2)},volume=0.8[mix];`;
  fc += `[mix]afade=t=out:st=${(fadeOutAt ?? total - 2.5).toFixed(2)}:d=2.5,loudnorm=I=-16:TP=-1.5:LRA=11[aout]`;
  ff([...ins, "-filter_complex", fc + ";" + `${last}format=yuv420p[vout]`.replace(/^/, ""), "-map", "[vout]", "-map", "[aout]", "-t", total.toFixed(3), "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-r", "30", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", outFile]);
  return { total, starts };
}

function writeScriptMd() {
  const lines = ["# Demo video script", "", "Main cut: about 2.5 minutes, 1920x1080. Teaser: 30 seconds, horizontal and vertical. Generated from `script.mjs` by `node make.mjs build`; edit that file, not this one.", "",
    "Rules kept throughout: fictional demo data only, no ADA CDT text, no em dashes, no competitor named, and no claim that is not shown on screen.", "",
    "## Intro (2.5 s)", "", `Card: SprintRay, Concept. Hook line: "${HOOK}"`, ""];
  SECTIONS.forEach((s, i) => lines.push(`## ${i + 1}. ${s.label}  (rail chip: ${s.chip})`, "", `**Narration:** ${s.say}`, "", "**Captions, in order:**", ...s.caps.map((c) => `- ${c}`), ""));
  lines.push("## Why it stands out (montage, about 12 s, captions only)", "", ...MONTAGE.map((m) => `- ${m}`), "", "Counters in the montage are facts from the app: 11 lab stages, 3 plan languages, 5 roles.", "",
    "## Outro (4.4 s)", "", `SprintRay Concept, ${LIVE_URL}, and the line: "Independent concept project, not affiliated with SprintRay."`, "");
  fs.writeFileSync(path.join(HERE, "script.md"), lines.join("\n"));
}

async function build() {
  writeScriptMd(); prepStage(); await renderFrames();
  const man = JSON.parse(fs.readFileSync(path.join(WORK, "manifest.json"), "utf8"));
  const narr = narrate();
  console.log("narration seconds:", Object.entries(narr).map(([k, v]) => `${k}=${v.sec.toFixed(1)}`).join(" "));
  const intro = { file: await recordStage("intro", "intro.html", "", beats(2.5) - 0.001), sec: beats(2.5) };
  const outro = { file: await recordStage("outro", "outro.html", `?url=${encodeURIComponent(LIVE_URL)}`, beats(4.4)), sec: beats(4.4) };
  const secs = SECTIONS.map((s) => ({ s, ...composeSection(s, man[s.id], narr[s.id]) }));
  // montage: fast footage from the finished section clips, six captions and four counters
  const pick = (id, at) => ({ src: pathToFileURL(path.join(SEG, id + ".mp4")).href, t: at });
  const mdata = [
    { ...pick("ai", 3.6), text: MONTAGE[0], ms: 1700 },
    { ...pick("claims", 2.2), text: MONTAGE[1], ms: 1700 },
    { ...pick("cases", 1.4), text: MONTAGE[2], count: 11, unit: "lab stages", ms: 1700 },
    { ...pick("explain", 4.0), text: MONTAGE[3], count: 3, unit: "languages", ms: 1700 },
    { ...pick("trust", 3.0), text: MONTAGE[4], count: 5, unit: "roles", ms: 1700 },
    { ...pick("speed", 2.0), text: MONTAGE[5], ms: 1700 },
  ];
  const montSec = beats(mdata.reduce((t, x) => t + x.ms, 0) / 1000 + 0.9);
  const montage = { file: await recordStage("montage", "montage.html", `?d=${encodeURIComponent(JSON.stringify(mdata))}`, montSec), sec: montSec };
  const parts = [intro, ...secs, montage, outro];
  const voices = secs.map((x, i) => ({ wav: narr[x.s.id].wav, part: i + 1 }));
  const total = parts.reduce((t, p) => t + p.sec, 0) - (parts.length - 1) * X;
  const music = makeMusic(total);
  const main = path.join(OUT, "sprintray-demo-main-1080p.mp4");
  const info = assemble(parts, voices, music, main);
  console.log("main:", info.total.toFixed(1), "s; section speed-ups:", secs.map((x) => `${x.s.id}=${x.speed.toFixed(2)}x`).join(" "));
  fs.writeFileSync(path.join(WORK, "timeline.json"), JSON.stringify({ parts: parts.map((p, i) => ({ file: path.basename(p.file), sec: p.sec, start: info.starts[i] })), total: info.total }, null, 1));
  await teaser(secs, intro, outro, music);
}

// ---- teaser: 30 s, horizontal and vertical ------------------------------------------------------------------------------------
async function teaser(secs, intro, outro, music) {
  const E = 7 * BEAT; // 4.375 s excerpts
  const pickList = [["ai", 2.6], ["patients", 4.5], ["cases", 3.2], ["claims", 6.0], ["explain", 3.6], ["trust", 3.0]];
  const ex = [];
  for (const [id, ss] of pickList) { const src = secs.find((x) => x.s.id === id).file; const f = path.join(SEG, `tz-${id}.mp4`); ff(["-ss", String(Math.min(ss, Math.max(0, dur(src) - E - 0.1))), "-t", String(E), "-i", src, "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-pix_fmt", "yuv420p", "-r", "30", "-an", f]); ex.push({ file: f, sec: E }); }
  const tIntro = { file: intro.file, sec: intro.sec }, tOutro = { file: outro.file, sec: beats(4.4) };
  const parts = [tIntro, ...ex, tOutro];
  const h = path.join(OUT, "sprintray-teaser-30s-horizontal-1920x1080.mp4");
  const info = assemble(parts, [], music, h);
  console.log("teaser horizontal:", info.total.toFixed(1), "s");
  // vertical: the horizontal teaser on a blurred copy of itself, with the hook above and the one-line promise below
  const v = path.join(OUT, "sprintray-teaser-30s-vertical-1080x1920.mp4");
  ff(["-i", h, "-loop", "1", "-framerate", "30", "-i", path.join(STAGE, "vert.png"), "-filter_complex",
    "[0:v]split=2[a][b];[a]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=28:6,eq=brightness=-0.12[bg];[b]scale=1080:-2[fg];[bg][fg]overlay=0:(H-h)/2[m];[m][1:v]overlay=0:0:shortest=1,format=yuv420p[v]",
    "-map", "[v]", "-map", "0:a", "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-r", "30", "-c:a", "copy", "-movflags", "+faststart", "-shortest", v]);
}

const mode = process.argv[2] || "all";
if (mode === "all" || mode === "capture") { const r = spawnSync("node", [path.join(HERE, "capture", "capture.mjs")], { stdio: "inherit", cwd: HERE, env: process.env }); if (r.status !== 0) { console.error("capture failed; fix the section above and re-run: node capture/capture.mjs <id>"); process.exit(1); } }
if (mode === "all" || mode === "build") await build();
