import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { freshDb } from "../../../test/db";
import { askClaude, rateLimited } from "./claude";

let t: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => { t = await freshDb(new Date()); });
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
const ask = () => askClaude({ actor: t.front, feature: "gap-filler", system: "s", prompt: "Hello Jane" });

describe("askClaude fallbacks", () => {
  it("returns null with no key and never calls the network", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    expect(await ask()).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });
  it("returns text with a key, strips em dashes and caps tokens", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key"); vi.stubEnv("COPILOT_PROVIDER", "live");
    const f = vi.fn().mockResolvedValue(new Response(JSON.stringify({ content: [{ type: "text", text: "Hi \u2014 there" }] }), { status: 200 }));
    vi.stubGlobal("fetch", f);
    const r = await askClaude({ actor: t.dentist, feature: "gap-filler", system: "s", prompt: "x", maxTokens: 99999 });
    expect(r?.text).toBe("Hi, there");
    expect(JSON.parse(f.mock.calls[0][1].body).max_tokens).toBe(600);
  });
  it("returns null when the network fails or the API errors", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key"); vi.stubEnv("COPILOT_PROVIDER", "live");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect(await askClaude({ actor: t.lab, feature: "gap-filler", system: "s", prompt: "x" })).toBeNull();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("no", { status: 500 })));
    expect(await askClaude({ actor: t.hygienist, feature: "gap-filler", system: "s", prompt: "x" })).toBeNull();
  });
  it("rate limits one user", () => { const now = Date.now(); const id = `rl-${now}`; for (let i = 0; i < 10; i++) expect(rateLimited(id, now)).toBe(false); expect(rateLimited(id, now)).toBe(true); });
});
