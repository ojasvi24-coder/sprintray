import { beforeAll, describe, expect, it } from "vitest";
import { freshDb } from "../../test/db";
import { ForbiddenError } from "@/lib/permissions";
import { getLedger, getStatement, postInsurancePayment, recordPayment } from "./billing";
import { submitClaim } from "./claims";
import { ValidationError } from "./validate";

let t: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => { t = await freshDb(new Date("2026-12-15T15:00:00Z")); });
const pid = () => t.db.patient.findFirstOrThrow({ where: { firstName: { not: "" } } }).then((p) => p.id);

describe("payments and the ledger", () => {
  it("records a patient payment as a credit and lowers the balance", async () => {
    const id = await pid();
    const before = (await getLedger(t.front, id)).balanceCents;
    await recordPayment(t.front, { patientId: id, amountCents: 2500, method: "cash" });
    const after = await getLedger(t.front, id);
    expect(after.balanceCents).toBe(before - 2500);
    expect(after.entries.at(-1)).toMatchObject({ kind: "patient_payment", amountCents: -2500, balanceAfterCents: after.balanceCents });
  });
  it("refuses bad amounts and roles without billing.write", async () => {
    const id = await pid();
    await expect(recordPayment(t.front, { patientId: id, amountCents: 0, method: "cash" })).rejects.toBeInstanceOf(ValidationError);
    await expect(recordPayment(t.front, { patientId: id, amountCents: 12.5, method: "cash" })).rejects.toBeInstanceOf(ValidationError);
    await expect(recordPayment(t.front, { patientId: id, amountCents: 100, method: "bitcoin" })).rejects.toBeInstanceOf(ValidationError);
    await expect(recordPayment(t.lab, { patientId: id, amountCents: 100, method: "cash" })).rejects.toBeInstanceOf(ForbiddenError);
  });
  it("builds a statement with a running balance", async () => {
    const s = await getStatement(t.front, await pid());
    expect(s?.entries.length).toBeGreaterThan(0);
    expect(s?.entries.at(-1)?.balanceAfterCents).toBe(s?.balanceCents);
  });
});

describe("sent claims", () => {
  it("post charges once, then take an insurance payment and become paid", async () => {
    const patientId = await pid();
    const claim = await t.db.claim.create({ data: { patientId, carrier: "Delta Demo Dental", status: "draft", createdAt: new Date(), dateOfService: "2026-12-14", lines: { create: { procedureCode: "SR-201", tooth: null, feeCents: 11000, materialCostCents: 0 } } } });
    const before = (await getLedger(t.front, patientId)).balanceCents;
    await submitClaim(t.front, claim.id);
    expect((await getLedger(t.front, patientId)).balanceCents).toBe(before + 11000);
    const after = await submitClaim(t.front, claim.id).catch((e) => e); // already sent
    expect(after).toBeInstanceOf(ValidationError);
    await postInsurancePayment(t.front, { claimId: claim.id, amountCents: 8000 });
    expect((await t.db.claim.findUniqueOrThrow({ where: { id: claim.id } })).status).toBe("paid");
    await expect(postInsurancePayment(t.front, { claimId: claim.id, amountCents: 1000 })).rejects.toThrow(/already/);
    expect((await getLedger(t.front, patientId)).balanceCents).toBe(before + 3000);
  });
  it("sends a self-pay claim without a clearinghouse and bills the patient", async () => {
    const c = await t.db.claim.create({ data: { patientId: await pid(), carrier: "Self pay", status: "draft", createdAt: new Date(), dateOfService: "2026-12-14", lines: { create: { procedureCode: "SR-401", tooth: "46", feeCents: 90000, materialCostCents: 0 } } } });
    const r = await submitClaim(t.front, c.id).catch((e) => e);
    if (r instanceof Error) throw r;
    const after = await t.db.claim.findUniqueOrThrow({ where: { id: c.id } });
    expect(JSON.parse(after.payload ?? "{}").mode).toBe("self_pay");
    expect(await t.db.ledgerEntry.count({ where: { claimId: c.id, kind: "charge" } })).toBe(1);
  });
});
