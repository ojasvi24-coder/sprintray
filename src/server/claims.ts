import { createHash } from "node:crypto";
import { z } from "zod";
import { assertCan } from "@/lib/permissions";
import { clearinghouse } from "@/adapters/clearinghouse";
import { appealInput, appealOutput, APPEAL_PROMPT, llmProvider } from "@/adapters/llm";
import { blocking, payerOf, scanClaim, type Attachment, type Issue } from "@/domain/claimRules";
import { getProcedure } from "@/domain/procedures";
import { zonedParts } from "@/domain/time";
import { audit, changes, created, type Actor } from "./audit";
import { getDb, type Db } from "./db";
import { postClaimCharges } from "./billing";
import { getNumbering } from "@/lib/numbering";
import { getTimeZone } from "./practice";
import { id as idSchema, parse, ValidationError } from "./validate";
import type { ClaimStatus } from "@/generated/prisma/enums";

type Claim = NonNullable<Awaited<ReturnType<Db["claim"]["findFirst"]>>>;
export const CLAIM_PAGE = 50;
const withParts = { lines: { orderBy: { id: "asc" } }, attachments: true } as const;
/** Service date as the practice calendar shows it. A stored date is used as is; a missing one comes from the creation instant in the practice time zone. */
const dateOf = (c: Claim, tz: string) => c.dateOfService ?? zonedParts(c.createdAt, tz).date;

/** Scan a set of claims with one extra query for history. */
async function detailer(db: Db, patientIds: string[]) {
  const tz = await getTimeZone();
  const numbering = await getNumbering();
  const history = patientIds.length ? await db.procedureHistory.findMany({ where: { patientId: { in: patientIds } } }) : [];
  return (c: Claim & { lines: { procedureCode: string; tooth: string | null; surfaces: string | null; feeCents: number }[]; attachments: { kind: string }[] }): { issues: Issue[]; feeCents: number } => ({
    issues: c.status === "draft" || c.status === "rejected"
      ? scanClaim({ numbering, payer: payerOf(c.carrier), lines: c.lines, narrative: c.narrative, attachments: c.attachments.map((a) => a.kind as Attachment), dateOfService: dateOf(c, tz), history: history.filter((h) => h.patientId === c.patientId) })
      : [],
    feeCents: c.lines.reduce((s, l) => s + l.feeCents, 0),
  });
}

export async function listClaims(actor: Actor, opts: { status?: ClaimStatus; page?: number } = {}) {
  assertCan(actor.role, "billing.read");
  const db = getDb();
  const rows = await db.claim.findMany({
    where: opts.status ? { status: opts.status } : {}, orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: CLAIM_PAGE, skip: Math.max(0, opts.page ?? 0) * CLAIM_PAGE,
    include: { ...withParts, patient: { select: { firstName: true, lastName: true } } },
  });
  const detail = await detailer(db, [...new Set(rows.map((r) => r.patientId))]);
  await audit(db, actor, "read", "claim_list", undefined, `n=${rows.length}`);
  const tz = await getTimeZone();
  return rows.map((c) => {
    const d = detail(c);
    return { id: c.id, patient: `${c.patient.firstName} ${c.patient.lastName}`, carrier: c.carrier, status: c.status, dateOfService: dateOf(c, tz), rejectReason: c.rejectReason, feeCents: d.feeCents, blockers: blocking(d.issues).length };
  });
}

async function load(db: Db, claimId: string) {
  const c = await db.claim.findUnique({ where: { id: parse(idSchema, claimId) }, include: withParts });
  if (!c) throw new ValidationError("Claim not found");
  return { claim: c, lines: c.lines, attachments: c.attachments, ...(await detailer(db, [c.patientId]))(c) };
}

export async function getClaim(actor: Actor, claimId: string) {
  assertCan(actor.role, "billing.read");
  const db = getDb();
  const c = await db.claim.findUnique({ where: { id: parse(idSchema, claimId) }, include: { ...withParts, patient: true } });
  if (!c) return null;
  const d = (await detailer(db, [c.patientId]))(c);
  const tz = await getTimeZone();
  const suggestion = await db.aiAction.findFirst({ where: { feature: `appeal:${c.id}`, status: "suggested" }, orderBy: { at: "desc" } });
  // One story: what the carrier paid, when, and what is still owed all come from the same ledger the patient page and aging report read.
  const entries = await db.ledgerEntry.findMany({ where: { patientId: c.patientId }, select: { claimId: true, kind: true, amountCents: true, at: true } });
  const paidRow = entries.filter((e) => e.claimId === c.id && e.kind === "insurance_payment").sort((a, b) => +b.at - +a.at)[0];
  const claimEntries = entries.filter((e) => e.claimId === c.id);
  const payment = paidRow ? { amountCents: -paidRow.amountCents, at: paidRow.at.toISOString(), claimBalanceCents: claimEntries.reduce((s, e) => s + e.amountCents, 0) } : null;
  const accountBalanceCents = entries.reduce((s, e) => s + e.amountCents, 0);
  await audit(db, actor, "read", "claim", c.id, `patient=${c.patientId}`);
  return {
    payment, accountBalanceCents,
    claim: { ...c, createdAt: c.createdAt.toISOString(), narrativeSignedAt: c.narrativeSignedAt?.toISOString() ?? null, dateOfService: dateOf(c, tz) },
    patient: { id: c.patientId, name: `${c.patient.firstName} ${c.patient.lastName}` }, lines: c.lines, attachments: c.attachments, ...d, suggestion,
  };
}

function assertOpen(c: Claim) {
  if (c.status !== "draft" && c.status !== "rejected") throw new ValidationError("This claim has already been sent.");
}

/** The dentist writes and signs the narrative. Saving is signing: who and when are kept on the claim and in the audit log. */
export async function saveNarrative(actor: Actor, claimId: string, narrative: string) {
  assertCan(actor.role, "claim.clinical");
  const text = parse(z.string().max(2000, "Narrative is too long"), narrative).trim() || null;
  const db = getDb();
  const { claim } = await load(db, claimId);
  assertOpen(claim);
  const sign = { narrativeSignedBy: text ? actor.name : null, narrativeSignedAt: text ? new Date() : null };
  await db.claim.update({ where: { id: claim.id }, data: { narrative: text, ...sign } });
  await audit(db, actor, "update", "claim", claim.id, text ? "narrative saved and signed" : "narrative cleared", changes({ narrative: claim.narrative, signedBy: claim.narrativeSignedBy }, { narrative: text, signedBy: sign.narrativeSignedBy }));
}

/** Appends a necessity draft built only from the patient's recorded findings. Never replaces what is already written. */
export async function draftNarrativeFor(actor: Actor, claimId: string, existing: string) {
  assertCan(actor.role, "claim.clinical");
  const db = getDb();
  const { claim } = await load(db, claimId);
  assertOpen(claim);
  const [lines, conds, numbering] = await Promise.all([
    db.claimLine.findMany({ where: { claimId: claim.id }, orderBy: { id: "asc" } }),
    db.toothCondition.findMany({ where: { patientId: claim.patientId, deletedAt: null } }),
    getNumbering(),
  ]);
  const { draftNarrative } = await import("@/domain/narrative");
  const { showTooth } = await import("@/domain/teeth");
  const r = draftNarrative(lines.map((l) => ({ label: getProcedure(l.procedureCode).label, tooth: l.tooth })), conds.map((c) => ({ tooth: c.tooth, condition: c.condition, surfaces: c.surfaces, note: c.note })), parse(z.string().max(2000), existing), (t) => showTooth(t, numbering));
  await audit(db, actor, "read", "claim", claim.id, "narrative draft (not saved)");
  return { text: r.text.slice(0, 2000), missing: r.missing, cited: r.cited, chartTeeth: r.chartTeeth };
}

export async function attachRecord(actor: Actor, claimId: string, kind: Attachment) {
  assertCan(actor.role, "claim.clinical");
  const k = parse(z.enum(["xray", "perio_chart"], { error: "Unknown attachment type" }), kind);
  const db = getDb();
  const { claim, attachments } = await load(db, claimId);
  assertOpen(claim);
  if (attachments.some((a) => a.kind === k)) return;
  const p = await db.patient.findUniqueOrThrow({ where: { id: claim.patientId } });
  const data = { claimId: claim.id, kind: k, ref: k === "xray" ? p.imagingAssetId ?? "demo-sample-radiograph" : "demo-sample-perio-chart", at: new Date() };
  const row = await db.claimAttachment.create({ data });
  await audit(db, actor, "create", "claim_attachment", row.id, `claim=${claim.id}`, created(data));
}

export async function setSurfaces(actor: Actor, claimId: string, lineId: string, surfaces: string) {
  assertCan(actor.role, "claim.clinical");
  const value = parse(z.string().regex(/^[MODBL]{0,5}$/, "Surfaces are letters from M, O, D, B, L."), surfaces.trim().toUpperCase());
  const db = getDb();
  const { claim, lines } = await load(db, claimId);
  assertOpen(claim);
  const line = lines.find((l) => l.id === lineId);
  if (!line) throw new ValidationError("Unknown claim line");
  await db.claimLine.update({ where: { id: line.id }, data: { surfaces: value } });
  await audit(db, actor, "update", "claim_line", line.id, `claim=${claim.id}`, changes({ surfaces: line.surfaces }, { surfaces: value }));
}

/** Claim Shield is enforced here, on the server, so no screen can send a blocked claim. */
export async function submitClaim(actor: Actor, claimId: string) {
  assertCan(actor.role, "billing.write");
  const db = getDb();
  const { claim, lines, attachments, issues } = await load(db, claimId);
  assertOpen(claim);
  const stop = blocking(issues);
  if (stop.length) throw new ValidationError(`Claim Shield found ${stop.length} problem${stop.length > 1 ? "s" : ""}. Open the claim to fix them.`);
  // A self-pay "claim" is a bill to the patient. It never goes to a clearinghouse.
  const selfPay = payerOf(claim.carrier) === "self_pay";
  const r = selfPay ? { accepted: true, reason: null, reference: "SELF-PAY" } : await clearinghouse.submit({ claimId: claim.id, carrier: claim.carrier, lines, narrative: claim.narrative, attachments: attachments.map((a) => a.kind) });
  const after = { status: (r.accepted ? "submitted" : "rejected") as ClaimStatus, submittedAt: new Date(), rejectReason: r.reason, payload: JSON.stringify({ mode: selfPay ? "self_pay" : clearinghouse.mode, reference: r.reference }) };
  await db.claim.update({ where: { id: claim.id }, data: after });
  if (r.accepted) { const tz = await getTimeZone(); await db.procedureHistory.createMany({ data: lines.map((l) => ({ patientId: claim.patientId, procedureCode: l.procedureCode, tooth: l.tooth, performedAt: dateOf(claim, tz) })) }); }
  if (r.accepted) await postClaimCharges(actor, claim.id);
  await audit(db, actor, "update", "claim", claim.id, `submit ${clearinghouse.mode} ${r.reference} accepted=${r.accepted}`, changes(claim, after));
  return r;
}

export async function draftAppeal(actor: Actor, claimId: string) {
  assertCan(actor.role, "billing.write");
  const db = getDb();
  const { claim, lines, attachments } = await load(db, claimId);
  if (claim.status !== "rejected") throw new ValidationError("Appeals are for denied claims.");
  const tz = await getTimeZone();
  const input = appealInput.parse({
    carrier: claim.carrier, claimId: claim.id, dateOfService: dateOf(claim, tz), denialReason: claim.rejectReason ?? "Not given",
    lines: lines.map((l) => ({ procedureCode: l.procedureCode, label: getProcedure(l.procedureCode).label, tooth: l.tooth })), narrative: claim.narrative, attachments: attachments.map((a) => a.kind),
  });
  const output = appealOutput.parse(await llmProvider.draftAppeal(input));
  const json = JSON.stringify(input);
  const row = await db.aiAction.create({
    data: { feature: `appeal:${claim.id}`, mode: llmProvider.mode, inputHash: createHash("sha256").update(json).digest("hex"), input: json, promptVersion: APPEAL_PROMPT.version, output: JSON.stringify(output), status: "suggested", at: new Date() },
  });
  await audit(db, actor, "create", "ai_action", row.id, `appeal claim=${claim.id} ${APPEAL_PROMPT.version}`);
  return row.id;
}

/** A person accepts or rejects every suggestion; only an accepted letter is saved on the claim. */
export async function decideAppeal(actor: Actor, actionId: string, accept: boolean) {
  assertCan(actor.role, "billing.write");
  const db = getDb();
  const a = await db.aiAction.findUnique({ where: { id: parse(idSchema, actionId) } });
  if (!a || a.status !== "suggested" || !a.feature.startsWith("appeal:")) throw new ValidationError("That suggestion is no longer open.");
  const status = accept ? "approved" : "rejected";
  await db.aiAction.update({ where: { id: a.id }, data: { status, approvedBy: actor.id, decidedAt: new Date() } });
  if (accept) await db.claim.update({ where: { id: a.feature.slice(7) }, data: { appealDraft: appealOutput.parse(JSON.parse(a.output)).letter } });
  await audit(db, actor, "update", "ai_action", a.id, status, changes({ status: a.status }, { status }));
}
