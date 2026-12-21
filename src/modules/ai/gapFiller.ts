import { z } from "zod";
import { assertCan, can } from "@/lib/permissions";
import { usd } from "@/domain/money";
import { getProcedure } from "@/domain/procedures";
import { audit, type Actor } from "@/server/audit";
import { getDb } from "@/server/db";
import { id as idSchema, parse, ValidationError } from "@/server/validate";
import { getTimeZone } from "@/server/practice";
import { askClaude, logAiUse } from "./claude";
import { callTool } from "./tools";

export interface Candidate { patientId: string; name: string; first: string; why: string; kind: "recall" | "plan"; valueCents: number; score: number; message: string; mode: "ai" | "fallback" }
export interface GapCard { key: string; day: "today" | "tomorrow"; room: string; from: string; to: string; minutes: number; startsAt: string; candidates: Candidate[] }
export interface GapFill { gaps: GapCard[]; recoveredCents: number; offered: number; booked: number }

export const OFFER_FEATURE = "gapfill.offer";

const draftMessage = (c: { first: string; why: string }, g: { day: string; from: string }, practice: string) =>
  `Hi ${c.first}, this is ${practice}. We have an opening ${g.day} at ${g.from} and you are due for ${c.why}. Want it? Reply YES and we will hold it for you.`;

/**
 * Open slots with ranked people to offer them to. Recall patients are ranked by how overdue they are and treatment plan
 * patients by the value of the work waiting; people already booked that day are left out. The message is a template,
 * optionally smoothed by the model. Nothing is sent: offering is simulated and logged, and a person marks a slot booked.
 */
export async function getGapFill(actor: Actor): Promise<GapFill> {
  assertCan(actor.role, "schedule.write");
  const db = getDb();
  const practice = (await db.practice.findFirst({ select: { name: true } }))?.name ?? "our practice";
  const gaps: GapCard[] = [];
  const seenPatients = new Set<string>();
  for (const day of ["today", "tomorrow"] as const) {
    const out = await callTool(actor, "find_schedule_gaps", { day, minMinutes: 45 });
    const d = out.data as { closed?: boolean; gaps?: { room: string; from: string; to: string; minutes: number; startsAt: string }[] };
    if (d.closed || !d.gaps) continue;
    for (const g of d.gaps.slice(0, 2)) {
      const [recalls, plans] = can(actor.role, "patient.read") ? await Promise.all([
        db.recall.findMany({ where: { status: "due" }, orderBy: { dueDate: "asc" }, take: 8, include: { patient: { select: { id: true, firstName: true, lastName: true } } } }),
        db.treatmentItem.findMany({ where: { status: "proposed", deletedAt: null }, orderBy: { feeCents: "desc" }, take: 8, include: { patient: { select: { id: true, firstName: true, lastName: true } } } }),
      ]) : [[], []];
      const busy = new Set((await db.appointment.findMany({ where: { deletedAt: null, status: { notIn: ["CANCELLED", "MISSED"] }, startsAt: { gte: new Date(g.startsAt), lt: new Date(new Date(g.startsAt).getTime() + 86_400_000) } }, select: { patientId: true } })).map((a) => a.patientId));
      const today = Date.now();
      const raw: Omit<Candidate, "message" | "mode">[] = [
        ...recalls.map((r) => { const over = Math.max(0, Math.round((today - new Date(r.dueDate).getTime()) / 86_400_000)); return { patientId: r.patient.id, name: `${r.patient.firstName} ${r.patient.lastName}`, first: r.patient.firstName, why: r.kind.toLowerCase(), kind: "recall" as const, valueCents: getProcedure("SR-201").feeCents, score: Math.min(100, 40 + over / 2) }; }),
        ...plans.map((p) => ({ patientId: p.patient.id, name: `${p.patient.firstName} ${p.patient.lastName}`, first: p.patient.firstName, why: `your planned ${p.label.toLowerCase()}`, kind: "plan" as const, valueCents: p.feeCents, score: Math.min(100, 35 + p.feeCents / 3000) })),
      ].filter((c) => !busy.has(c.patientId) && !seenPatients.has(c.patientId)).sort((a, b) => b.score - a.score).slice(0, 3);
      raw.forEach((c) => seenPatients.add(c.patientId));
      const candidates: Candidate[] = [];
      for (const c of raw) {
        const base = draftMessage(c, { day, from: g.from }, practice);
        const ai = await askClaude({ actor, feature: "gap-filler", maxTokens: 120, system: "You write one short, friendly text message from a dental office offering an open appointment. Under 45 words. Keep every fact given. Do not mention any medical details.", prompt: `Practice: ${practice}. Patient first name: ${c.first}. Opening: ${day} at ${g.from}. Reason: ${c.why}.` });
        candidates.push({ ...c, message: ai?.text ?? base, mode: ai ? "ai" : "fallback" });
      }
      gaps.push({ key: `${day}-${g.room}-${g.startsAt}`, day, room: g.room, from: g.from, to: g.to, minutes: g.minutes, startsAt: g.startsAt, candidates });
    }
  }
  const rows = await db.aiAction.findMany({ where: { feature: OFFER_FEATURE }, select: { status: true, input: true } });
  const recoveredCents = rows.filter((r) => r.status === "approved").reduce((s, r) => s + (JSON.parse(r.input ?? "{}") as { valueCents?: number }).valueCents!, 0);
  await audit(db, actor, "read", "schedule", undefined, `gap filler n=${gaps.length}`);
  if (gaps.length) await logAiUse(actor, "gap-filler", "shown", gaps.some((g) => g.candidates.some((c) => c.mode === "ai")) ? "ai" : "fallback");
  return { gaps: gaps.slice(0, 4), recoveredCents, offered: rows.length, booked: rows.filter((r) => r.status === "approved").length };
}

const offerInput = z.object({ patientId: idSchema, gapKey: z.string().max(120), valueCents: z.number().int().min(0).max(5_000_000), message: z.string().max(600), mode: z.enum(["ai", "fallback"]) });

/** Simulated send: records the offer and the message. No text is sent. */
export async function offerSlot(actor: Actor, raw: unknown) {
  assertCan(actor.role, "schedule.write");
  const i = parse(offerInput, raw);
  const db = getDb();
  const p = await db.patient.findFirst({ where: { id: i.patientId, deletedAt: null }, select: { id: true } });
  if (!p) throw new ValidationError("Patient not found");
  const row = await db.aiAction.create({ data: { feature: OFFER_FEATURE, mode: "simulated", inputHash: `${i.patientId}|${i.gapKey}`.slice(0, 60), input: JSON.stringify({ patientId: i.patientId, gapKey: i.gapKey, valueCents: i.valueCents, message: i.message }), output: `Offer to ${i.patientId} (simulated, not sent)`, status: "suggested", at: new Date() } });
  await audit(db, actor, "create", "gap_offer", row.id, `patient=${i.patientId} simulated`);
  await logAiUse(actor, "gap-filler", "accepted", i.mode, row.id);
  return { id: row.id };
}

/** A person confirms the patient took the slot. This is what counts as revenue recovered. */
export async function markSlotBooked(actor: Actor, id: string) {
  assertCan(actor.role, "schedule.write");
  const db = getDb();
  const done = await db.aiAction.updateMany({ where: { id: parse(idSchema, id), feature: OFFER_FEATURE, status: "suggested" }, data: { status: "approved", approvedBy: actor.id, decidedAt: new Date() } });
  if (!done.count) throw new ValidationError("That offer is already closed.");
  await audit(db, actor, "update", "gap_offer", id, "booked");
}

export async function openOffers(actor: Actor) {
  assertCan(actor.role, "schedule.write");
  const rows = await getDb().aiAction.findMany({ where: { feature: OFFER_FEATURE, status: "suggested" }, orderBy: { at: "desc" }, take: 6 });
  const people = await getDb().patient.findMany({ where: { id: { in: rows.map((r) => (JSON.parse(r.input ?? "{}") as { patientId: string }).patientId) } }, select: { id: true, firstName: true, lastName: true } });
  void getTimeZone; void usd;
  return rows.map((r) => { const d = JSON.parse(r.input ?? "{}") as { patientId: string; valueCents: number }; const p = people.find((x) => x.id === d.patientId); return { id: r.id, name: p ? `${p.firstName} ${p.lastName}` : "Patient", valueCents: d.valueCents }; });
}
