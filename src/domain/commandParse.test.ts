import { describe, expect, it } from "vitest";
import { parseCommand } from "./commandParse";
import { predictReady } from "./labEta";
import { describeProcedure } from "./planExplain";

describe("parseCommand", () => {
  it("turns sentences into one proposed page", () => {
    expect(parseCommand("book Maria Lopez for a cleaning tomorrow")?.href).toBe("/schedule/new?q=maria%20lopez");
    expect(parseCommand("show denied claims")?.href).toBe("/claims?status=rejected");
    expect(parseCommand("who is overdue")?.href).toBe("/billing/aging");
    expect(parseCommand("hello")).toBeNull();
    expect(parseCommand("make me a sandwich please")).toBeNull();
  });
});
describe("lab eta", () => {
  it("adds up the remaining steps and shrinks as the case advances", () => {
    const now = new Date("2026-12-21T15:00:00Z");
    const early = predictReady("crown", "queued", now, 1), late = predictReady("crown", "curing", now);
    expect(early.remainingMin).toBeGreaterThan(late.remainingMin);
    expect(predictReady("crown", "delivered", now).remainingMin).toBe(0);
    expect(early.readyAt.getTime()).toBe(now.getTime() + early.remainingMin * 60_000);
  });
});
describe("plan explainer text", () => {
  it("has all three languages and a fallback, and no em dashes", () => {
    for (const l of ["en", "es", "hi"] as const) for (const lv of ["simple", "standard"] as const) { const x = describeProcedure("Crown, porcelain", l, lv); expect(x.length).toBeGreaterThan(10); expect(x).not.toMatch(/\u2014/); }
    expect(describeProcedure("Zzz", "es", "simple")).toMatch(/dentista/);
  });
});
