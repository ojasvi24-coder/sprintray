import { beforeAll, describe, expect, it } from "vitest";
import { freshDb } from "../../test/db";
import { ForbiddenError } from "@/lib/permissions";
import { attachRecord, decideAppeal, draftAppeal, getClaim, listClaims, saveNarrative, submitClaim } from "./claims";

let t: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => { t = await freshDb(new Date()); });

describe("claim shield and clearinghouse (demo)", () => {
  it("catches the missing X-ray and the frequency conflict, then sends once fixed", async () => {
    const id = t.ids.shieldClaimId;
    expect((await getClaim(t.front, id))!.issues.map((i) => i.ruleId)).toEqual(expect.arrayContaining(["xray", "narrative", "frequency"]));
    await expect(submitClaim(t.front, id)).rejects.toThrow(/Claim Shield/);
    await attachRecord(t.front, id, "xray");
    await saveNarrative(t.front, id, "Crown fractured through the margin with recurrent decay; replacement required.");
    expect((await submitClaim(t.front, id)).reference).toMatch(/^DEMO-/);
    expect((await t.db.claim.findUniqueOrThrow({ where: { id } })).status).toBe("submitted");
    await expect(submitClaim(t.front, id)).rejects.toThrow(/already been sent/);
  });
  it("drafts an appeal that is only saved when a person accepts it", async () => {
    const claim = () => t.db.claim.findUniqueOrThrow({ where: { id: t.ids.deniedClaimId } });
    const id = await draftAppeal(t.front, t.ids.deniedClaimId);
    expect((await claim()).appealDraft).toBeNull();
    await decideAppeal(t.front, id, true);
    expect((await claim()).appealDraft).toContain("reconsideration");
    const a = await t.db.aiAction.findUniqueOrThrow({ where: { id } });
    expect(a).toMatchObject({ status: "approved", approvedBy: t.front.id, promptVersion: "appeal-v1", mode: "mock" });
    expect(a.input && a.decidedAt).toBeTruthy();
  });
  it("lets the dentist read but not send, and keeps the lab out", async () => {
    expect((await listClaims(t.dentist)).length).toBeGreaterThan(0);
    await expect(submitClaim(t.dentist, t.ids.deniedClaimId)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listClaims(t.lab)).rejects.toBeInstanceOf(ForbiddenError);
  });
});
