import { z } from "zod";
import { assertCan, can, type Permission } from "@/lib/permissions";
import { transition, legalEvents, type CaseEvent, type CaseState } from "@/domain/caseMachine";
import { pipelineStatus } from "@/domain/pipeline";
import { RESIN_COST_CENTS_PER_ML, RESIN_ML_PER_UNIT } from "@/domain/config";
import { getProcedure } from "@/domain/procedures";
import { audit, changes, created, type Actor } from "./audit";
import { submitClaim } from "./claims";
import { getDb } from "./db";
import { getTimeZone } from "./practice";
import { zonedParts } from "@/domain/time";
import { id as idSchema, parse, ValidationError } from "./validate";

/** Who may fire each event. Clinical sign-off is the dentist; production is the lab; billing is billing. */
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
const eventType = z.enum(Object.keys(EVENT_PERMISSION) as [CaseEvent["type"], ...CaseEvent["type"][]], { error: "Unknown event" });

export async function listCases(actor: Actor) {
  assertCan(actor.role, "case.read");
  const db = getDb();
  const rows = await db.case.findMany({ include: { patient: { select: { firstName: true, lastName: true } }, treatmentItem: { select: { tooth: true } } }, orderBy: { dueAt: "asc" } });
  await audit(db, actor, "read", "case_list", undefined, `n=${rows.length}`);
  return rows.map((c) => {
    const first = legalEvents(c.state as CaseState).find((t) => !NEEDS_REASON.has(t) && t !== "DESIGN_REJECTED");
    return { id: c.id, patientId: c.patientId, patient: `${c.patient.firstName} ${c.patient.lastName}`, indication: c.type, state: c.state as CaseState, dueAt: c.dueAt?.toISOString() ?? null, sameDay: c.sameDay, reprints: c.reprintCount, tooth: c.treatmentItem?.tooth ?? null,
      next: first ? { type: first, label: EVENT_LABEL[first], allowed: can(actor.role, EVENT_PERMISSION[first]) } : null };
  });
}

export async function getCase(actor: Actor, caseId: string) {
  assertCan(actor.role, "case.read");
  const db = getDb();
  const c = await db.case.findUnique({ where: { id: parse(idSchema, caseId) }, include: { patient: true, treatmentItem: true, mesh: true, events: { orderBy: [{ at: "asc" }, { id: "asc" }] }, materialUses: { include: { lot: true } } } });
  if (!c) return null;
  const claim = can(actor.role, "billing.read") ? await db.claim.findFirst({ where: { caseId: c.id }, include: { lines: true } }) : null;
  await audit(db, actor, "read", "case", c.id, `patient=${c.patientId}`);
  const actions = legalEvents(c.state as CaseState).map((t) => ({ type: t, label: EVENT_LABEL[t], allowed: can(actor.role, EVENT_PERMISSION[t]), needsReason: NEEDS_REASON.has(t) }));
  return {
    case: { ...c, indication: c.type, dueAt: c.dueAt?.toISOString() ?? null },
    patient: { id: c.patient.id, name: `${c.patient.firstName} ${c.patient.lastName}` }, item: c.treatmentItem, mesh: c.mesh,
    timeline: c.events.map((e) => ({ ...e, at: e.at.toISOString() })), claim, lines: claim?.lines ?? [],
    uses: c.materialUses.map((u) => ({ lotNo: u.lot.lotNo, ml: u.ml })), actions,
  };
}

export async function advanceCase(actor: Actor, caseId: string, type: CaseEvent["type"], reason?: string, opts: { now?: Date } = {}) {
  const event = parse(eventType, type);
  assertCan(actor.role, EVENT_PERMISSION[event]);
  const db = getDb();
  const c = await db.case.findUnique({ where: { id: parse(idSchema, caseId) } });
  if (!c) throw new ValidationError("Case not found");
  const ev = (NEEDS_REASON.has(event) ? { type: event, reason: reason?.trim().slice(0, 300) || "Not specified" } : { type: event }) as CaseEvent;
  const stale = "That step is not available from the case's current stage. Refresh and try again.";
  let next;
  try { next = transition({ state: c.state as CaseState, reprintCount: c.reprintCount }, ev); }
  catch { throw new ValidationError(stale); }
  // Billing goes through Claim Shield first, so a blocked claim leaves the case where it is.
  if (event === "BILLED") {
    const claim = await db.claim.findFirst({ where: { caseId: c.id } });
    if (claim) await submitClaim(actor, claim.id);
  }
  const after = { state: next.state, status: pipelineStatus(next.state), reprintCount: next.reprintCount };
  // Conditional on the stage just read, so a double click advances once.
  const moved = await db.case.updateMany({ where: { id: c.id, state: c.state }, data: after });
  if (!moved.count) throw new ValidationError(stale);
  await db.caseEvent.create({ data: { caseId: c.id, type: event, fromState: c.state, toState: next.state, actor: actor.name, reason: "reason" in ev ? ev.reason : null, at: new Date() } });
  await db.event.create({ data: { topic: "case", payload: JSON.stringify({ caseId: c.id, state: next.state }) } });
  if (event === "DELIVERED") await ensureClaimDraft(actor, c.id, opts.now ?? new Date());
  await audit(db, actor, "update", "case", c.id, event, changes(c, after));
  return next.state;
}

/** Delivery generates the claim line from the case: code, tooth, fee and resin cost. Nothing is retyped. */
async function ensureClaimDraft(actor: Actor, caseId: string, now: Date) {
  const db = getDb();
  if (await db.claim.findFirst({ where: { caseId } })) return;
  const c = await db.case.findUniqueOrThrow({ where: { id: caseId }, include: { treatmentItem: true } });
  const item = c.treatmentItem;
  if (!item) return;
  const pol = await db.insurancePolicy.findFirst({ where: { patientId: c.patientId } });
  const def = getProcedure(item.procedureCode), ml = RESIN_ML_PER_UNIT[c.type] ?? 0;
  const data = { patientId: c.patientId, caseId, carrier: pol?.carrier ?? "Self pay", status: "draft" as const, createdAt: now, dateOfService: zonedParts(now, await getTimeZone()).date }; // the practice's calendar day, not UTC's
  const claim = await db.claim.create({ data: { ...data, lines: { create: { procedureCode: item.procedureCode, tooth: item.tooth, feeCents: def.feeCents, materialCostCents: Math.round(ml * RESIN_COST_CENTS_PER_ML) } } } });
  await audit(db, actor, "create", "claim", claim.id, `case=${caseId}`, created(data));
}
