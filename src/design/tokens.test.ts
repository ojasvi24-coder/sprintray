import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { tokens } from "./tokens";

const lum = (h: string) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a: string, b: string) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const hue = (h: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx === mn) return 0; const d = mx - mn; const x = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (x * 60 + 360) % 360; };

describe.each(["dark", "light"] as const)("%s palette", (name) => {
  const t = tokens[name];
  it("keeps accent tokens red, never blue, indigo or violet", () => {
    for (const k of ["primary", "link", "progress"] as const) { const h = hue(t[k]); expect(h < 25 || h > 335, `${k} ${t[k]} hue ${h}`).toBe(true); }
  });
  it("keeps the error colour clearly apart from the brand accent", () => {
    expect(Math.abs(hue(t.error) - hue(t.primary))).toBeGreaterThan(12);
  });
  it("meets AA for text on buttons and on every surface", () => {
    expect(ratio(t.primaryText, t.primary)).toBeGreaterThanOrEqual(4.5);
    for (const surface of [t.bg, t.surface, t.overlay]) for (const k of ["text", "textMuted", "link", "done", "warn", "error"] as const) expect(ratio(t[k], surface), `${k} on ${surface}`).toBeGreaterThanOrEqual(4.5);
  });
});

it("globals.css mirrors the tokens and holds no leftover indigo or blue", () => {
  const css = readFileSync("src/app/globals.css", "utf8").toLowerCase();
  for (const t of [tokens.dark, tokens.light]) for (const v of Object.values(t)) expect(css).toContain(v.toLowerCase());
  for (const old of ["#5a62e8", "#4f46e5", "#a5abff", "#4338ca", "#6cb1ff", "#1d4ed8"]) expect(css).not.toContain(old);
});
