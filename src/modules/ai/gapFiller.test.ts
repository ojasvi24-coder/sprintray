import { beforeAll, describe, expect, it } from "vitest";
import { freshDb } from "../../../test/db";
import { ForbiddenError } from "@/lib/permissions";
import { getGapFill, markSlotBooked, offerSlot, openOffers } from "./gapFiller";

let t: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => { process.env.COPILOT_PROVIDER = "mock"; t = await freshDb(new Date()); });

describe("gap filler", () => {
  it("ranks people, falls back to a template, and never sends", async () => {
    await expect(getGapFill(t.lab)).rejects.toBeInstanceOf(ForbiddenError);
    const g = await getGapFill(t.front);
    const c = g.gaps.flatMap((x) => x.candidates);
    for (const x of c) { expect(x.mode).toBe("fallback"); expect(x.message).not.toMatch(/\u2014/); }
    expect(c.length).toBeGreaterThan(0);
    const gap = g.gaps.find((x) => x.candidates.length)!;
    const first = gap.candidates[0];
    const { id } = await offerSlot(t.front, { patientId: first.patientId, gapKey: gap.key, valueCents: first.valueCents, message: first.message, mode: "fallback" });
    expect((await openOffers(t.front)).length).toBe(1);
    expect((await getGapFill(t.front)).recoveredCents).toBe(0);
    await markSlotBooked(t.front, id);
    expect((await getGapFill(t.front)).recoveredCents).toBe(first.valueCents);
    await expect(markSlotBooked(t.front, id)).rejects.toThrow();
    expect(await t.db.auditLog.count({ where: { entity: "gap_offer" } })).toBeGreaterThanOrEqual(2);
  });
});
