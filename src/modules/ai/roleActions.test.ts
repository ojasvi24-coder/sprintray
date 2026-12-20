import { beforeAll, describe, expect, it } from "vitest";
import { freshDb } from "../../../test/db";
import { runCopilot } from "./orchestrator";
import { mockProvider } from "./mockProvider";

let t: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => { t = await freshDb(new Date("2026-12-15T15:00:00Z")); });
const ask = (actor: typeof t.dentist, q: string) => runCopilot(actor, [{ role: "user", content: q }], () => {}, mockProvider);

describe("copilot role-aware read actions", () => {
  it("answers unsigned notes, denied claims and recalls with the matching tool and changes nothing", async () => {
    const before = await t.db.appointment.count();
    for (const [q, tool] of [["Which notes are unsigned?", "unsigned_notes"], ["Show denied claims", "denied_claims"], ["Which recalls are due?", "due_recalls"]] as const) {
      const r = await ask(t.admin, q);
      expect(r.tools.map((x) => x.name), q).toContain(tool);
      expect(r.proposals ?? []).toHaveLength(0);
    }
    expect(await t.db.appointment.count()).toBe(before);
  });
  it("refuses denied claims to the lab tech and unsigned notes to the front desk", async () => {
    const lab = await ask(t.lab, "Show denied claims");
    expect(lab.text).toMatch(/not allowed|permission|can't|cannot|role/i);
    const front = await ask(t.front, "Which notes are unsigned?");
    expect(front.text).toMatch(/not allowed|permission|can't|cannot|role/i);
  });
  it("builds a briefing from only the parts the role may read", async () => {
    const lab = await ask(t.lab, "Brief me for the day");
    expect(lab.text).not.toMatch(/denied claims|unsigned notes/);
    const dentist = await ask(t.dentist, "Brief me for the day");
    expect(dentist.text).toMatch(/unsigned notes/);
  });
});
