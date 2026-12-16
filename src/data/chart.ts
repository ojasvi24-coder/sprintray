import { and, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getDb } from "@/db/client";
import { appointments, cases, caseEvents, events, imagingAssets, insurancePolicies, patients, procedureHistory, toothConditions, treatmentItems } from "@/db/schema";
import { audit, type Actor } from "@/auth/audit";
import { assertCan, can } from "@/auth/permissions";
import { estimate, getCdt } from "@/domain/cdt";
import { estimatePlan, type Benefits } from "@/domain/estimate";
import { latestSnapshots, snapshotIssues } from "@/data/eligibility";
import { KIT_FOR_INDICATION, MATERIAL_FOR_INDICATION } from "@/domain/config";
import { CONDITION_CHOICES, isTooth, toDatasetNotation } from "@/domain/teeth";
import meshes from "@/data/meshes.json";

export class ValidationError extends Error {}

export async function getChart(actor: Actor, patientId: string) {
  assertCan(actor.role, "patient.read");
  const db = getDb();
  const [patient] = await db.select().from(patients).where(eq(patients.id, patientId));
  if (!patient) return null;
  const conditions = await db.select().from(toothConditions).where(eq(toothConditions.patientId, patientId));
  const items = await db.select().from(treatmentItems).where(eq(treatmentItems.patientId, patientId));
  const patientCases = await db.select().from(cases).where(eq(cases.patientId, patientId));
  const [pano] = patient.imagingAssetId ? await db.select().from(imagingAssets).where(eq(imagingAssets.id, patient.imagingAssetId)) : [];
  const showMoney = can(actor.role, "patient.insurance.read");
  const [policy] = showMoney ? await db.select().from(insurancePolicies).where(eq(insurancePolicies.patientId, patientId)) : [];
  // Verified benefits win over the policy on file. Recomputed on every load, so editing the plan re-estimates it.
  const snap = showMoney ? (await latestSnapshots(db, [patientId])).get(patientId) : undefined;
  const benefits: Benefits | null = !policy ? null : snap
    ? { active: snap.active, remaining: snap.remaining, deductible: snap.deductible, deductibleMet: snap.deductibleMet, coverageBasic: policy.coverageBasic, coverageMajor: policy.coverageMajor, waitingMajorUntil: snap.waitingMajorUntil }
    : { active: true, remaining: Math.max(0, policy.annualMax - policy.usedYtd), deductible: 0, deductibleMet: 0, coverageBasic: policy.coverageBasic, coverageMajor: policy.coverageMajor, waitingMajorUntil: null };
  const history = showMoney ? await db.select().from(procedureHistory).where(eq(procedureHistory.patientId, patientId)) : [];
  const priced = showMoney ? estimatePlan(items.filter((i) => i.status !== "completed").map((i) => ({ id: i.id, code: i.cdtCode, tooth: i.tooth, phase: i.phase })), benefits, history) : null;
  const plan = items.map((i) => ({ ...i, estimate: priced?.lines.get(i.id) ?? null }));
  const verification = snap ? { status: snap.status, verifiedAt: snap.verifiedAt, version: snap.version, issues: snapshotIssues(snap), remaining: snap.remaining } : null;
  await audit(db, actor, "read", "chart", patientId, `conditions=${conditions.length} plan=${items.length}`);
  return { patient: { ...patient, syntheaId: undefined }, conditions, plan, cases: patientCases, pano: pano ?? null, verification };
}

export async function addCondition(actor: Actor, patientId: string, tooth: string, condition: string) {
  assertCan(actor.role, "chart.write");
  if (!isTooth(tooth)) throw new ValidationError("Unknown tooth");
  if (!(CONDITION_CHOICES as readonly string[]).includes(condition)) throw new ValidationError("Unknown condition");
  const db = getDb();
  const id = `tc_${randomUUID().slice(0, 8)}`;
  await db.insert(toothConditions).values({ id, patientId, tooth, kind: "existing", condition, recordedAt: new Date().toISOString() });
  await audit(db, actor, "write", "tooth_condition", id, `tooth=${tooth} ${condition}`);
  return id;
}

export async function removeCondition(actor: Actor, id: string) {
  assertCan(actor.role, "chart.write");
  const db = getDb();
  await db.delete(toothConditions).where(eq(toothConditions.id, id));
  await audit(db, actor, "delete", "tooth_condition", id);
}

export async function planProcedure(actor: Actor, patientId: string, tooth: string | null, code: string) {
  assertCan(actor.role, "chart.write");
  const def = getCdt(code);
  if (def.tooth === "tooth" && !(tooth && isTooth(tooth))) throw new ValidationError("This procedure needs a tooth");
  const db = getDb();
  const [policy] = await db.select().from(insurancePolicies).where(eq(insurancePolicies.patientId, patientId));
  const est = estimate(code, policy ?? null);
  const id = `ti_${randomUUID().slice(0, 8)}`;
  await db.insert(treatmentItems).values({ id, patientId, phase: 1, tooth: def.tooth === "tooth" ? tooth : null, cdtCode: code, label: def.label, feeCents: def.feeCents, insuranceCents: est.insuranceCents, status: "proposed" });
  await audit(db, actor, "write", "treatment_item", id, `code=${code} tooth=${tooth ?? "-"}`);
  return id;
}

export async function removePlanItem(actor: Actor, id: string) {
  assertCan(actor.role, "chart.write");
  const db = getDb();
  await db.delete(treatmentItems).where(and(eq(treatmentItems.id, id), eq(treatmentItems.status, "proposed")));
  await audit(db, actor, "delete", "treatment_item", id);
}

/** Accepting a plan item that a SprintRay-style appliance produces creates its case, with the scan attached. No retyping. */
export async function acceptPlanItem(actor: Actor, itemId: string) {
  assertCan(actor.role, "chart.write");
  const db = getDb();
  const [item] = await db.select().from(treatmentItems).where(eq(treatmentItems.id, itemId));
  if (!item) throw new ValidationError("Plan item not found");
  if (item.status !== "proposed") return null; // idempotent: a double click must not create two cases
  const def = getCdt(item.cdtCode);
  if (!def.indication) {
    await db.update(treatmentItems).set({ status: "accepted" }).where(eq(treatmentItems.id, itemId));
    await audit(db, actor, "write", "treatment_item", itemId, "accepted");
    return null;
  }
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const appts = await db.select().from(appointments).where(eq(appointments.patientId, item.patientId));
  const upcoming = appts.filter((a) => a.startsAt.slice(0, 10) >= today && a.status !== "cancelled" && a.status !== "no_show").sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
  const dueAt = upcoming ? upcoming.startsAt : new Date(now.getTime() + 24 * 3600_000).toISOString();
  const want = item.tooth ? toDatasetNotation(item.tooth) : null;
  const mesh = (want && meshes.meshes.find((m) => m.annotations.some((a) => a.quadrant === want.quadrant && a.tooth === want.tooth))) || meshes.meshes[0];
  const caseId = `case_${randomUUID().slice(0, 8)}`;
  await db.insert(cases).values({
    id: caseId, patientId: item.patientId, treatmentItemId: itemId, indication: def.indication, kit: KIT_FOR_INDICATION[def.indication],
    material: MATERIAL_FOR_INDICATION[def.indication], state: "planned", reprintCount: 0, dueAt, sameDay: def.indication === "crown" && !!upcoming && upcoming.startsAt.slice(0, 10) === today,
    meshAssetId: mesh.id, createdAt: now.toISOString(),
  });
  await db.insert(caseEvents).values({ id: `ce_${caseId}_0`, caseId, type: "CREATED", fromState: null, toState: "planned", actor: actor.name, reason: `From plan item ${itemId}`, at: now.toISOString() });
  await db.update(treatmentItems).set({ status: "in_case" }).where(eq(treatmentItems.id, itemId));
  await db.insert(events).values({ at: now.toISOString(), topic: "case", payload: JSON.stringify({ caseId, state: "planned" }) });
  await audit(db, actor, "write", "case", caseId, `from=${itemId}`);
  return caseId;
}
