import { desc, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getDb } from "@/db/client";
import { caseEvents, cases, claimLines, claims, events, imagingAssets, insurancePolicies, materialUses, patients, treatmentItems } from "@/db/schema";
import { audit, type Actor } from "@/auth/audit";
import { assertCan, can, type Permission } from "@/auth/permissions";
import { transition, legalEvents, type CaseEvent, type CaseState } from "@/domain/caseMachine";
import { RESIN_COST_CENTS_PER_ML, RESIN_ML_PER_UNIT } from "@/domain/config";
import { getCdt } from "@/domain/cdt";
import { ValidationError } from "@/data/chart";
import { submitClaim } from "@/data/claims";

/** Who may fire each event. Clinical sign-off is the dentist; production is the lab; billing is front desk or manager. */
export const EVENT_PERMISSION: Record<CaseEvent["type"], Permission> = {
  SCAN_RECEIVED: "case.advance", DESIGN_READY: "case.advance", DESIGN_APPROVED: "ai.approve", DESIGN_REJECTED: "ai.approve",
  QUEUED: "queue.manage", PRINT_STARTED: "queue.manage", PRINT_FAILED: "queue.manage", PRINT_DONE: "queue.manage", WASH_DONE: "queue.manage", CURE_DONE: "queue.manage",
  QC_FAILED: "queue.manage", DELIVERED: "case.advance", BILLED: "billing.write",
};
export const EVENT_LABEL: Record<CaseEvent["type"], string> = {
  SCAN_RECEIVED: "Receive scan (simulated scanner)", DESIGN_READY: "Generate design (simulated)", DESIGN_APPROVED: "Approve design", DESIGN_REJECTED: "Reject design",
  QUEUED: "Add to print queue", PRINT_STARTED: "Start print (simulated)", PRINT_FAILED: "Report print failure", PRINT_DONE: "Print finished", WASH_DONE: "Wash finished", CURE_DONE: "Cure finished",
  QC_FAILED: "Fail quality check", DELIVERED: "Mark delivered", BILLED: "Submit claim",
};
const NEEDS_REASON = new Set<CaseEvent["type"]>(["PRINT_FAILED", "QC_FAILED"]);

export async function listCases(actor: Actor) {
  assertCan(actor.role, "case.read");
  const db = getDb();
  const rows = await db.select({ c: cases, f: patients.firstName, l: patients.lastName, tooth: treatmentItems.tooth }).from(cases)
    .innerJoin(patients, eq(patients.id, cases.patientId)).leftJoin(treatmentItems, eq(treatmentItems.id, cases.treatmentItemId));
  await audit(db, actor, "read", "case_list", undefined, `n=${rows.length}`);
  return rows.map(({ c, f, l, tooth }) => ({ id: c.id, patientId: c.patientId, patient: `${f} ${l}`, indication: c.indication, state: c.state as CaseState, dueAt: c.dueAt, sameDay: c.sameDay, reprints: c.reprintCount, tooth }));
}

export async function getCase(actor: Actor, id: string) {
  assertCan(actor.role, "case.read");
  const db = getDb();
  const [c] = await db.select().from(cases).where(eq(cases.id, id));
  if (!c) return null;
  const [p] = await db.select().from(patients).where(eq(patients.id, c.patientId));
  const [item] = c.treatmentItemId ? await db.select().from(treatmentItems).where(eq(treatmentItems.id, c.treatmentItemId)) : [];
  const timeline = await db.select().from(caseEvents).where(eq(caseEvents.caseId, id)).orderBy(caseEvents.at);
  const [mesh] = c.meshAssetId ? await db.select().from(imagingAssets).where(eq(imagingAssets.id, c.meshAssetId)) : [];
  const [claim] = can(actor.role, "billing.read") ? await db.select().from(claims).where(eq(claims.caseId, id)) : [];
  const lines = claim ? await db.select().from(claimLines).where(eq(claimLines.claimId, claim.id)) : [];
  const uses = await db.select().from(materialUses).where(eq(materialUses.caseId, id));
  await audit(db, actor, "read", "case", id);
  const actions = legalEvents(c.state as CaseState).map((t) => ({ type: t, label: EVENT_LABEL[t], allowed: can(actor.role, EVENT_PERMISSION[t]), needsReason: NEEDS_REASON.has(t) }));
  return { case: c, patient: p ? { id: p.id, name: `${p.firstName} ${p.lastName}` } : null, item: item ?? null, timeline, mesh: mesh ?? null, claim: claim ?? null, lines, uses, actions };
}

export async function advanceCase(actor: Actor, id: string, type: CaseEvent["type"], reason?: string) {
  if (!(type in EVENT_PERMISSION)) throw new ValidationError("Unknown event");
  assertCan(actor.role, EVENT_PERMISSION[type]);
  const db = getDb();
  const [c] = await db.select().from(cases).where(eq(cases.id, id));
  if (!c) throw new ValidationError("Case not found");
  const ev = (NEEDS_REASON.has(type) ? { type, reason: reason?.trim() || "Not specified" } : { type }) as CaseEvent;
  let next;
  try { next = transition({ state: c.state as CaseState, reprintCount: c.reprintCount }, ev); }
  catch { throw new ValidationError("That step is not available from the case's current stage. Refresh and try again."); } // also covers a double click
  // Billing goes through Claim Shield first, so a blocked claim leaves the case where it is.
  if (type === "BILLED") {
    const [claim] = await db.select().from(claims).where(eq(claims.caseId, id));
    if (claim) await submitClaim(actor, claim.id);
  }
  const now = new Date().toISOString();
  await db.update(cases).set({ state: next.state, reprintCount: next.reprintCount }).where(eq(cases.id, id));
  await db.insert(caseEvents).values({ id: `ce_${randomUUID().slice(0, 8)}`, caseId: id, type, fromState: c.state, toState: next.state, actor: actor.name, reason: "reason" in ev ? ev.reason : null, at: now });
  await db.insert(events).values({ at: now, topic: "case", payload: JSON.stringify({ caseId: id, state: next.state }) });
  if (type === "DELIVERED") await ensureClaimDraft(id);
  await audit(db, actor, "write", "case", id, `${type} ${c.state}->${next.state}`);
  return next.state;
}

/** Delivery generates the claim line from the case: CDT code from the plan item, tooth, fee, and resin cost. Nothing is retyped. */
async function ensureClaimDraft(caseId: string) {
  const db = getDb();
  const [existing] = await db.select().from(claims).where(eq(claims.caseId, caseId));
  if (existing) return;
  const [c] = await db.select().from(cases).where(eq(cases.id, caseId));
  const [item] = c.treatmentItemId ? await db.select().from(treatmentItems).where(eq(treatmentItems.id, c.treatmentItemId)) : [];
  if (!item) return;
  const [pol] = await db.select().from(insurancePolicies).where(eq(insurancePolicies.patientId, c.patientId));
  const claimId = `clm_${randomUUID().slice(0, 8)}`;
  const def = getCdt(item.cdtCode);
  const ml = RESIN_ML_PER_UNIT[c.indication] ?? 0;
  await db.insert(claims).values({ id: claimId, patientId: c.patientId, caseId, carrier: pol?.carrier ?? "Self pay", status: "draft", createdAt: new Date().toISOString(), dateOfService: new Date().toISOString().slice(0, 10) });
  await db.insert(claimLines).values({ id: `cl_${claimId}`, claimId, cdtCode: item.cdtCode, tooth: item.tooth, feeCents: def.feeCents, materialCostCents: Math.round(ml * RESIN_COST_CENTS_PER_ML) });
}

export const recentEvents = async (limit = 20) => getDb().select().from(events).orderBy(desc(events.seq)).limit(limit);
