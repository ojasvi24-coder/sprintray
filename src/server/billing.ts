// Patient ledger. One sign convention everywhere: charges are positive, payments and credits are negative, the balance is the sum.
// Payments are recorded by staff. Nothing here moves real money: there is no card processor.
import { z } from "zod";
import { assertCan } from "@/lib/permissions";
import { audit, changes, created, type Actor } from "./audit";
import { getDb } from "./db";
import { id as idSchema, parse, ValidationError } from "./validate";

export const PAYMENT_METHODS = ["cash", "check", "card", "other"] as const;
const MAX_CENTS = 5_000_000; // $50,000 in one posting keeps typos from becoming real numbers

export interface LedgerRow { id: string; kind: string; amountCents: number; memo: string; at: string; claimId: string | null; balanceAfterCents: number }

/** Entries oldest first with a running balance, plus the current total. */
export async function getLedger(actor: Actor, patientId: string) {
  assertCan(actor.role, "billing.read");
  const db = getDb();
  const pid = parse(idSchema, patientId);
  const rows = await db.ledgerEntry.findMany({ where: { patientId: pid }, orderBy: [{ at: "asc" }, { id: "asc" }] });
  let run = 0;
  const entries: LedgerRow[] = rows.map((r) => { run += r.amountCents; return { id: r.id, kind: r.kind, amountCents: r.amountCents, memo: r.memo, at: r.at.toISOString(), claimId: r.claimId, balanceAfterCents: run }; });
  await audit(db, actor, "read", "ledger", pid, `n=${rows.length}`);
  return { entries, balanceCents: run };
}

const paymentInput = z.object({
  patientId: idSchema,
  amountCents: z.number().int().min(1, "Enter an amount above zero.").max(MAX_CENTS, "That amount is too large."),
  method: z.enum(PAYMENT_METHODS, { error: "Choose how it was paid." }),
  memo: z.string().trim().max(120).optional(),
});

export async function recordPayment(actor: Actor, raw: unknown) {
  assertCan(actor.role, "billing.write");
  const i = parse(paymentInput, raw);
  const db = getDb();
  const patient = await db.patient.findFirst({ where: { id: i.patientId, deletedAt: null }, select: { id: true } });
  if (!patient) throw new ValidationError("Patient not found");
  const data = { patientId: i.patientId, kind: "patient_payment", amountCents: -i.amountCents, memo: i.memo ? `Payment by ${i.method}: ${i.memo}` : `Payment by ${i.method}`, at: new Date() };
  const row = await db.ledgerEntry.create({ data });
  await audit(db, actor, "create", "ledger_entry", row.id, `patient=${i.patientId}`, created({ kind: data.kind, amountCents: data.amountCents, method: i.method }));
  return { id: row.id };
}

const insuranceInput = z.object({ claimId: idSchema, amountCents: z.number().int().min(1, "Enter an amount above zero.").max(MAX_CENTS, "That amount is too large.") });

/** Posts what the carrier paid against a sent claim and marks the claim paid. */
export async function postInsurancePayment(actor: Actor, raw: unknown) {
  assertCan(actor.role, "billing.write");
  const i = parse(insuranceInput, raw);
  const db = getDb();
  const claim = await db.claim.findUnique({ where: { id: i.claimId } });
  if (!claim) throw new ValidationError("Claim not found");
  if (claim.status !== "submitted" && claim.status !== "accepted") throw new ValidationError(claim.status === "paid" ? "This claim is already marked paid." : "Only a sent claim can be paid.");
  const data = { patientId: claim.patientId, claimId: claim.id, kind: "insurance_payment", amountCents: -i.amountCents, memo: `${claim.carrier} payment`, at: new Date() };
  const claimed = await db.claim.updateMany({ where: { id: claim.id, status: { in: ["submitted", "accepted"] } }, data: { status: "paid" } });
  if (!claimed.count) throw new ValidationError("This claim is already marked paid.");
  const row = await db.ledgerEntry.create({ data });
  await audit(db, actor, "create", "ledger_entry", row.id, `claim=${claim.id}`, created({ kind: data.kind, amountCents: data.amountCents }));
  await applyPaymentToBenefits(actor, claim, i.amountCents);
  return { id: row.id };
}

/**
 * What the carrier paid is also benefit used. So the policy's Used goes up, the newest benefit check's Remaining goes down,
 * and the plan line that produced the claim is closed out with the real insurance amount in place of the estimate.
 */
async function applyPaymentToBenefits(actor: Actor, claim: { id: string; patientId: string; caseId: string | null; lines?: unknown }, paidCents: number) {
  const db = getDb();
  const policy = await db.insurancePolicy.findFirst({ where: { patientId: claim.patientId } });
  if (policy) {
    const used = Math.min(policy.annualMax, policy.usedYtd + paidCents);
    await db.insurancePolicy.update({ where: { id: policy.id }, data: { usedYtd: used } });
    await audit(db, actor, "update", "insurance_policy", policy.id, `claim=${claim.id} paid`, changes({ usedYtd: policy.usedYtd }, { usedYtd: used }));
  }
  const snap = await db.benefitSnapshot.findFirst({ where: { patientId: claim.patientId }, orderBy: { version: "desc" } });
  if (snap) {
    const remaining = Math.max(0, snap.remaining - paidCents);
    await db.benefitSnapshot.update({ where: { id: snap.id }, data: { remaining } });
    await audit(db, actor, "update", "benefit_snapshot", snap.id, `claim=${claim.id} paid`, changes({ remaining: snap.remaining }, { remaining }));
  }
  const c = claim.caseId ? await db.case.findUnique({ where: { id: claim.caseId }, select: { treatmentItemId: true } }) : null;
  const item = c?.treatmentItemId ? await db.treatmentItem.findUnique({ where: { id: c.treatmentItemId } }) : null;
  if (item) {
    await db.treatmentItem.update({ where: { id: item.id }, data: { status: "completed", insuranceCents: paidCents } });
    await audit(db, actor, "update", "treatment_item", item.id, `claim=${claim.id} paid`, changes({ status: item.status, insuranceCents: item.insuranceCents }, { status: "completed", insuranceCents: paidCents }));
  }
}

/** Charges for a sent claim land on the ledger once, so the balance reflects what the practice billed. */
export async function postClaimCharges(actor: Actor, claimId: string, at = new Date()) {
  const db = getDb();
  if (await db.ledgerEntry.findFirst({ where: { claimId, kind: "charge" }, select: { id: true } })) return 0;
  const claim = await db.claim.findUniqueOrThrow({ where: { id: claimId }, include: { lines: true } });
  const rows = claim.lines.map((l) => ({ patientId: claim.patientId, claimId, kind: "charge", amountCents: l.feeCents, memo: `${l.procedureCode}${l.tooth ? ` tooth ${l.tooth}` : ""}`, at }));
  if (rows.length) await db.ledgerEntry.createMany({ data: rows });
  await audit(db, actor, "create", "ledger_charges", claimId, `lines=${rows.length}`);
  return rows.length;
}

export async function getStatement(actor: Actor, patientId: string) {
  assertCan(actor.role, "billing.read");
  const db = getDb();
  const patient = await db.patient.findFirst({ where: { id: parse(idSchema, patientId), deletedAt: null } });
  if (!patient) return null;
  const practice = await db.practice.findFirstOrThrow({ select: { name: true } });
  const ledger = await getLedger(actor, patient.id);
  await audit(db, actor, "read", "statement", patient.id);
  return { practice: practice.name, patient: { id: patient.id, name: `${patient.firstName} ${patient.lastName}`, address: [patient.address1, patient.city, patient.state, patient.postalCode].filter(Boolean).join(", ") }, ...ledger };
}

/** Open balances by age, per patient and in total. */
export async function getAging(actor: Actor, asOf = new Date()) {
  assertCan(actor.role, "billing.read");
  const db = getDb();
  const { ageBalance } = await import("@/domain/aging");
  const rows = await db.ledgerEntry.findMany({ select: { patientId: true, amountCents: true, at: true } });
  const by = new Map<string, { amountCents: number; at: Date }[]>();
  for (const r of rows) (by.get(r.patientId) ?? by.set(r.patientId, []).get(r.patientId)!).push(r);
  const aged = [...by].map(([patientId, es]) => ({ patientId, ...ageBalance(es, asOf) })).filter((a) => a.total > 0).sort((a, b) => b.total - a.total);
  const people = await db.patient.findMany({ where: { id: { in: aged.map((a) => a.patientId) } }, select: { id: true, firstName: true, lastName: true } });
  const name = new Map(people.map((p) => [p.id, `${p.firstName} ${p.lastName}`]));
  const totals = aged.reduce((t, a) => ({ "0-30": t["0-30"] + a["0-30"], "31-60": t["31-60"] + a["31-60"], "61-90": t["61-90"] + a["61-90"], "90+": t["90+"] + a["90+"], total: t.total + a.total }), { "0-30": 0, "31-60": 0, "61-90": 0, "90+": 0, total: 0 });
  await audit(db, actor, "read", "ledger", undefined, `aging n=${aged.length}`);
  return { rows: aged.map((a) => ({ ...a, patient: name.get(a.patientId) ?? "Unknown" })), totals };
}
