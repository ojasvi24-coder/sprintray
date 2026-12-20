import { beforeAll, describe, expect, it } from "vitest";
import { freshDb } from "../../test/db";
import { ForbiddenError } from "@/lib/permissions";
import { postInsurancePayment } from "./billing";
import { attachRecord, decideAppeal, draftAppeal, getClaim, listClaims, saveNarrative, submitClaim } from "./claims";

let t: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => { t = await freshDb(new Date()); });

describe("claim shield and clearinghouse (demo)", () => {
  it("catches the missing X-ray and the frequency conflict, then sends once fixed", async () => {
    const id = t.ids.shieldClaimId;
    expect((await getClaim(t.front, id))!.issues.map((i) => i.ruleId)).toEqual(expect.arrayContaining(["xray", "narrative", "frequency"]));
    await expect(submitClaim(t.front, id)).rejects.toThrow(/Claim Shield/);
    await expect(attachRecord(t.front, id, "xray")).rejects.toBeInstanceOf(ForbiddenError);
    await attachRecord(t.dentist, id, "xray");
    await saveNarrative(t.dentist, id, "Crown fractured through the margin with recurrent decay; replacement required.");
    const signed = await t.db.claim.findUniqueOrThrow({ where: { id } });
    expect(signed.narrativeSignedBy).toBe(t.dentist.name);
    expect(signed.narrativeSignedAt).toBeInstanceOf(Date);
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
  it("posts an insurance payment once and keeps the ledger, claim, benefits and plan line on one story", async () => {
    const claim = await t.db.claim.findFirstOrThrow({ where: { status: "submitted" }, include: { lines: true } });
    const before = await t.db.insurancePolicy.findFirstOrThrow({ where: { patientId: claim.patientId } });
    await postInsurancePayment(t.front, { claimId: claim.id, amountCents: 30000 });
    const after = await t.db.insurancePolicy.findFirstOrThrow({ where: { patientId: claim.patientId } });
    expect(after.usedYtd).toBe(Math.min(before.annualMax, before.usedYtd + 30000));
    const d = (await getClaim(t.front, claim.id))!;
    expect(d.claim.status).toBe("paid");
    expect(d.payment).toMatchObject({ amountCents: 30000 });
    expect(d.payment!.claimBalanceCents).toBe(claim.lines.reduce((s, l) => s + l.feeCents, 0) - 30000);
    await expect(postInsurancePayment(t.front, { claimId: claim.id, amountCents: 30000 })).rejects.toThrow(/already marked paid/);
    expect((await t.db.insurancePolicy.findFirstOrThrow({ where: { patientId: claim.patientId } })).usedYtd).toBe(after.usedYtd);
    const log = await t.db.auditLog.findMany({ where: { entityId: { in: [claim.id] } } });
    expect(log.length).toBeGreaterThan(0);
  });
  it("lets the dentist read but not send, and keeps the lab out", async () => {
    expect((await listClaims(t.dentist)).length).toBeGreaterThan(0);
    await expect(submitClaim(t.dentist, t.ids.deniedClaimId)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listClaims(t.lab)).rejects.toBeInstanceOf(ForbiddenError);
  });
});
