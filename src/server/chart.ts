import { z } from "zod";
import { assertCan, can } from "@/lib/permissions";
import { PROCEDURES, estimate, getProcedure, type ProcedureCode } from "@/domain/procedures";
import { estimatePlan, type Benefits } from "@/domain/estimate";
import { KIT_FOR_INDICATION, MATERIAL_FOR_INDICATION } from "@/domain/config";
import { CONDITION_CHOICES, isTooth, normalizeSurfaces, toDatasetNotation } from "@/domain/teeth";
import { zonedParts } from "@/domain/time";
import meshes from "@/data/meshes.json";
import { audit, created, removed, changes, type Actor } from "./audit";
import { getDb } from "./db";
import { latestSnapshots, snapshotIssues } from "./eligibility";
import { getTimeZone } from "./practice";
import { gapsForPatient } from "./recordGaps";
import { id as idSchema, parse, ValidationError } from "./validate";

const tooth = z.string().refine(isTooth, "Unknown tooth");
const code = z.enum(PROCEDURES.map((c) => c.code) as [ProcedureCode, ...ProcedureCode[]], { error: "Unknown procedure" });

export async function getChart(actor: Actor, patientId: string) {
  assertCan(actor.role, "chart.read");
  const db = getDb();
  const patient = await db.patient.findFirst({ where: { id: parse(idSchema, patientId), deletedAt: null }, include: { imagingAsset: true } });
  if (!patient) return null;
  const where = { patientId: patient.id, deletedAt: null };
  const conditions = await db.toothCondition.findMany({ where, orderBy: { recordedAt: "asc" } });
  await healAcceptedItems(actor, patient.id);
  const items = await db.treatmentItem.findMany({ where, orderBy: [{ phase: "asc" }, { id: "asc" }] });
  const patientCases = await db.case.findMany({ where: { patientId: patient.id } });
  const showMoney = can(actor.role, "patient.insurance.read");
  const policy = showMoney ? await db.insurancePolicy.findFirst({ where: { patientId: patient.id } }) : null;
  // Verified benefits win over the policy on file. Recomputed on every load, so editing the plan re-estimates it.
  const snap = showMoney ? (await latestSnapshots(db, [patient.id])).get(patient.id) : undefined;
  const benefits: Benefits | null = !policy ? null : snap
    ? { active: snap.active, remaining: snap.remaining, deductible: snap.deductible, deductibleMet: snap.deductibleMet, coverageBasic: policy.coverageBasic, coverageMajor: policy.coverageMajor, waitingMajorUntil: snap.waitingMajorUntil }
    : { active: true, remaining: Math.max(0, policy.annualMax - policy.usedYtd), deductible: 0, deductibleMet: 0, coverageBasic: policy.coverageBasic, coverageMajor: policy.coverageMajor, waitingMajorUntil: null };
  const history = showMoney ? await db.procedureHistory.findMany({ where: { patientId: patient.id } }) : [];
  const priced = showMoney ? estimatePlan(items.filter((i) => i.status !== "completed" && i.status !== "declined").map((i) => ({ id: i.id, code: i.procedureCode, tooth: i.tooth, phase: i.phase })), benefits, history) : null;
  const plan = items.map((i) => ({ ...i, estimate: priced?.lines.get(i.id) ?? null }));
  const verification = snap ? { status: snap.status, verifiedAt: snap.verifiedAt.toISOString(), version: snap.version, issues: snapshotIssues(snap), remaining: snap.remaining } : null;
  const gaps = await gapsForPatient(patient.id, items.filter((i) => i.status === "proposed").map((i) => i.procedureCode));
  await audit(db, actor, "read", "chart", patient.id, `conditions=${conditions.length} plan=${items.length}`);
  // Every chart shows sample images. Patients without an attached radiograph get a stable pick from the public samples, and each chart gets three intraoral photos.
  const samples = await db.imagingAsset.findMany({ where: { kind: { in: ["pano", "intraoral"] } }, orderBy: { key: "asc" } });
  const panos = samples.filter((a) => a.kind === "pano"), intraoral = samples.filter((a) => a.kind === "intraoral");
  const h = [...patient.id].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const pano = patient.imagingAsset ?? (panos.length ? panos[h % panos.length] : null);
  const photos = intraoral.length ? [0, 1, 2].map((i) => intraoral[(h + i * 4) % intraoral.length].src) : [];
  return { patient: { ...patient, syntheaId: undefined }, conditions, plan, cases: patientCases.map((c) => ({ ...c, indication: c.type })), pano, photos, verification, gaps };
}

export async function addCondition(actor: Actor, patientId: string, toothNo: string, condition: string, detail: { surfaces?: string; note?: string } = {}) {
  assertCan(actor.role, "clinical.write");
  const data = { patientId: parse(idSchema, patientId), tooth: parse(tooth, toothNo), kind: "existing", condition: parse(z.enum(CONDITION_CHOICES, { error: "Unknown condition" }), condition), surfaces: normalizeSurfaces(parse(z.string().regex(/^[MODBLmodbl]*$/, "Surfaces are M, O, D, B or L.").optional(), detail.surfaces)), note: parse(z.string().trim().max(500).optional(), detail.note) || null, recordedAt: new Date() };
  const db = getDb();
  const row = await db.toothCondition.create({ data });
  await audit(db, actor, "create", "tooth_condition", row.id, `patient=${data.patientId}`, created(data));
  return row.id;
}

export async function removeCondition(actor: Actor, conditionId: string) {
  assertCan(actor.role, "clinical.write");
  const db = getDb();
  const before = await db.toothCondition.findFirst({ where: { id: parse(idSchema, conditionId), deletedAt: null } });
  if (!before) return;
  await db.toothCondition.update({ where: { id: before.id }, data: { deletedAt: new Date() } });
  await audit(db, actor, "delete", "tooth_condition", before.id, "soft delete", removed(before));
}

export async function planProcedure(actor: Actor, patientId: string, toothNo: string | null, procedure: string) {
  assertCan(actor.role, "clinical.write");
  const def = getProcedure(parse(code, procedure));
  if (def.tooth === "tooth" && !(toothNo && isTooth(toothNo))) throw new ValidationError("This procedure needs a tooth");
  const db = getDb();
  const pid = parse(idSchema, patientId);
  const policy = await db.insurancePolicy.findFirst({ where: { patientId: pid } });
  const type = await db.procedureType.findUniqueOrThrow({ where: { code: def.code } });
  const data = { patientId: pid, procedureTypeId: type.id, phase: 1, tooth: def.tooth === "tooth" ? toothNo : null, procedureCode: def.code, label: def.label, feeCents: def.feeCents, insuranceCents: estimate(def.code, policy).insuranceCents, status: "proposed" };
  const row = await db.treatmentItem.create({ data });
  await audit(db, actor, "create", "treatment_item", row.id, `patient=${pid}`, created(data));
  return row.id;
}

export async function removePlanItem(actor: Actor, itemId: string) {
  assertCan(actor.role, "clinical.write");
  const db = getDb();
  const before = await db.treatmentItem.findFirst({ where: { id: parse(idSchema, itemId), status: "proposed", deletedAt: null } });
  if (!before) return;
  await db.treatmentItem.update({ where: { id: before.id }, data: { deletedAt: new Date() } });
  await audit(db, actor, "delete", "treatment_item", before.id, "soft delete", removed(before));
}

/** An accepted item that needs lab work but has no case (older data) gets its case when the chart is opened by someone who can write. */
async function healAcceptedItems(actor: Actor, patientId: string) {
  if (!can(actor.role, "clinical.write")) return;
  const db = getDb();
  const stray = await db.treatmentItem.findMany({ where: { patientId, status: "accepted", deletedAt: null, cases: { none: {} } } });
  for (const item of stray) {
    if (!getProcedure(item.procedureCode).indication) continue;
    await db.treatmentItem.update({ where: { id: item.id }, data: { status: "in_case" } });
    await openCaseFor(actor, item);
  }
}

/** Accepting a plan item that an appliance is produced for creates its case, with the scan attached. */
export async function acceptPlanItem(actor: Actor, itemId: string) {
  assertCan(actor.role, "clinical.write");
  const db = getDb();
  const item = await db.treatmentItem.findFirst({ where: { id: parse(idSchema, itemId), deletedAt: null } });
  if (!item) throw new ValidationError("Plan item not found");
  if (item.status !== "proposed") return null;
  const def = getProcedure(item.procedureCode);
  const nextStatus = def.indication ? "in_case" : "accepted";
  // Claim the item first: of two concurrent clicks only one sees "proposed", so only one case is made.
  const claimed = await db.treatmentItem.updateMany({ where: { id: item.id, status: "proposed" }, data: { status: nextStatus } });
  if (!claimed.count) return null;
  await audit(db, actor, "update", "treatment_item", item.id, undefined, changes({ status: item.status }, { status: nextStatus }));
  if (!def.indication) return null;
  return openCaseFor(actor, item);
}

/** Creates the lab case for a plan item that is produced in a case. One place, used by accepting and by the backfill. */
async function openCaseFor(actor: Actor, item: { id: string; patientId: string; procedureCode: string; tooth: string | null }) {
  const db = getDb();
  const def = getProcedure(item.procedureCode);
  if (!def.indication) return null;

  const now = new Date(), tz = await getTimeZone(), today = zonedParts(now, tz).date;
  const upcoming = (await db.appointment.findMany({ where: { patientId: item.patientId, deletedAt: null, status: { notIn: ["CANCELLED", "MISSED"] } }, orderBy: { startsAt: "asc" } }))
    .find((a) => zonedParts(a.startsAt, tz).date >= today);
  const want = item.tooth ? toDatasetNotation(item.tooth) : null;
  const mesh = (want && meshes.meshes.find((m) => m.annotations.some((a) => a.quadrant === want.quadrant && a.tooth === want.tooth))) || meshes.meshes[0];
  const asset = await db.imagingAsset.findUnique({ where: { key: mesh.id } });
  const practice = await db.practice.findFirstOrThrow();
  const data = {
    practiceId: practice.id, patientId: item.patientId, treatmentItemId: item.id, appointmentId: upcoming?.id ?? null, type: def.indication,
    kit: KIT_FOR_INDICATION[def.indication], material: MATERIAL_FOR_INDICATION[def.indication], state: "planned", reprintCount: 0,
    dueAt: upcoming?.startsAt ?? new Date(now.getTime() + 24 * 3600_000), sameDay: def.indication === "crown" && !!upcoming && zonedParts(upcoming.startsAt, tz).date === today,
    meshAssetId: asset?.id ?? null, createdAt: now,
  };
  const row = await db.case.create({ data: { ...data, events: { create: { type: "CREATED", toState: "planned", actor: actor.name, reason: "From treatment plan", at: now } } } });
  await db.event.create({ data: { topic: "case", payload: JSON.stringify({ caseId: row.id, state: "planned" }) } });
  await audit(db, actor, "create", "case", row.id, `from=${item.id}`, created(data));
  return row.id;
}

/** The patient said no. The item stays on the plan, struck through, and drops out of totals and estimates. It can be reconsidered. */
export async function declinePlanItem(actor: Actor, itemId: string) {
  assertCan(actor.role, "clinical.write");
  const db = getDb();
  const item = await db.treatmentItem.findFirst({ where: { id: parse(idSchema, itemId), deletedAt: null } });
  if (!item) throw new ValidationError("Plan item not found");
  if (item.status !== "proposed") throw new ValidationError("Only an item that is still proposed can be declined.");
  await db.treatmentItem.updateMany({ where: { id: item.id, status: "proposed" }, data: { status: "declined" } });
  await audit(db, actor, "update", "treatment_item", item.id, "declined", changes({ status: item.status }, { status: "declined" }));
}

export async function reconsiderPlanItem(actor: Actor, itemId: string) {
  assertCan(actor.role, "clinical.write");
  const db = getDb();
  const item = await db.treatmentItem.findFirst({ where: { id: parse(idSchema, itemId), deletedAt: null, status: "declined" } });
  if (!item) throw new ValidationError("Plan item not found");
  await db.treatmentItem.update({ where: { id: item.id }, data: { status: "proposed" } });
  await audit(db, actor, "update", "treatment_item", item.id, "reconsidered", changes({ status: "declined" }, { status: "proposed" }));
}

/** Phase 1 is urgent or now, 2 is next, 3 is later. Insurance estimates run in phase order. */
export async function setPlanPhase(actor: Actor, itemId: string, phase: number) {
  assertCan(actor.role, "clinical.write");
  const p = parse(z.number().int().min(1).max(3), phase);
  const db = getDb();
  const item = await db.treatmentItem.findFirst({ where: { id: parse(idSchema, itemId), deletedAt: null } });
  if (!item) throw new ValidationError("Plan item not found");
  if (item.status === "completed" || item.status === "in_case") throw new ValidationError("This item is already under way.");
  await db.treatmentItem.update({ where: { id: item.id }, data: { phase: p } });
  await audit(db, actor, "update", "treatment_item", item.id, undefined, changes({ phase: item.phase }, { phase: p }));
}
