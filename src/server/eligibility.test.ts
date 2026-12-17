import { beforeAll, describe, expect, it } from "vitest";
import { freshDb } from "../../test/db";
import { ForbiddenError } from "@/lib/permissions";
import { latestSnapshots, snapshotIssues, verifyUpcoming } from "./eligibility";
import { getScheduleWindow } from "./schedule";

const now = new Date("2026-12-15T15:00:00Z");
let t: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => { t = await freshDb(now); });

describe("eligibility copilot (demo adapter)", () => {
  it("verifies the next 48 hours, flags the exhausted maximum and does not repeat fresh checks", async () => {
    const r = await verifyUpcoming(t.front, { now });
    expect(r.checked).toBeGreaterThan(0);
    expect(r.attention).toBeGreaterThan(0);
    const id = t.ids.scenario.maxedOut;
    const snap = (await latestSnapshots(t.db, [id])).get(id)!;
    expect(snap.status).toBe("attention");
    expect(snapshotIssues(snap)).toContain("Annual maximum used up");
    expect(snap.mode).toBe("demo");
    expect((await verifyUpcoming(t.front, { now })).checked).toBe(0);
  });
  it("keeps every version", async () => {
    await verifyUpcoming(t.front, { now: new Date(now.getTime() + 25 * 3600_000) });
    expect(Math.max(...(await t.db.benefitSnapshot.findMany()).map((x) => x.version))).toBeGreaterThanOrEqual(2);
  });
  it("is closed to roles without permission", async () => {
    await expect(verifyUpcoming(t.lab, { now })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(getScheduleWindow(t.lab)).rejects.toBeInstanceOf(ForbiddenError);
  });
});
