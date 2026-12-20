import { assertCan } from "@/lib/permissions";
import { audit, type Actor } from "@/server/audit";
import { getDb } from "@/server/db";
import { getTimeZone } from "@/server/practice";
import { z } from "zod";
import { id as idSchema, parse, ValidationError } from "@/server/validate";
import { ESCALATION_FEATURE, REQUEST_FEATURE, type Line } from "./server";

export type InboxKind = "escalation" | "new_appointment" | "reschedule" | "refill_question" | "billing_question" | "new_patient_form";
export interface InboxItem { id: string; kind: InboxKind; title: string; patient: { id: string; name: string } | null; who: string | null; note: string; transcript: Line[]; at: string; handled: boolean; reply: string | null; repliedBy: string | null; status: "open" | "replied" | "handled" }
const TITLES: Record<InboxKind, string> = { escalation: "Escalated chat", new_appointment: "Appointment request", reschedule: "Reschedule request", refill_question: "Refill question", billing_question: "Billing question", new_patient_form: "New patient form" };

/** Portal requests and escalations for staff. Transcript text is shown as plain text. */
export async function listInbox(actor: Actor): Promise<{ items: InboxItem[]; open: number; tz: string }> {
  assertCan(actor.role, "patient.read");
  const db = getDb();
  const rows = await db.aiAction.findMany({ where: { feature: { in: [REQUEST_FEATURE, ESCALATION_FEATURE] } }, orderBy: { at: "desc" }, take: 50 });
  const parsed = rows.map((r) => ({ r, d: JSON.parse(r.input ?? "{}") as { kind?: string; patientId?: string | null; name?: string | null; note?: string; reason?: string; transcript?: Line[]; reply?: string | null; repliedBy?: string | null } }));
  const ids = [...new Set(parsed.map((p) => p.d.patientId).filter((x): x is string => !!x))];
  const people = await db.patient.findMany({ where: { id: { in: ids } }, select: { id: true, firstName: true, lastName: true } });
  await audit(db, actor, "read", "portal_inbox", undefined, `n=${rows.length}`);
  const items = parsed.map(({ r, d }): InboxItem => {
    const p = people.find((x) => x.id === d.patientId);
    const kind: InboxKind = r.feature === ESCALATION_FEATURE ? "escalation" : (d.kind && d.kind in TITLES ? (d.kind as InboxKind) : "new_appointment");
    const handled = r.status !== "suggested";
    return { id: r.id, kind, title: TITLES[kind], patient: p ? { id: p.id, name: `${p.firstName} ${p.lastName}` } : null, who: d.name ?? null, note: d.note ?? d.reason ?? "", transcript: d.transcript ?? [], at: r.at.toISOString(), handled, reply: d.reply ?? null, repliedBy: d.repliedBy ?? null, status: d.reply ? "replied" : handled ? "handled" : "open" };
  });
  return { items, open: items.filter((i) => !i.handled).length, tz: await getTimeZone() };
}

const replyText = z.string().trim().min(2, "Write a reply first.").max(1000, "Keep the reply under 1,000 characters.");

/** Staff reply to a portal request. The reply is stored with the request, the request is closed, and the audit log says who answered. Nothing is sent: there is no email or text gateway. */
export async function replyToRequest(actor: Actor, id: string, text: string) {
  assertCan(actor.role, "patient.read");
  const reply = parse(replyText, text);
  const db = getDb();
  const row = await db.aiAction.findFirst({ where: { id: parse(idSchema, id), feature: { in: [REQUEST_FEATURE, ESCALATION_FEATURE] } } });
  if (!row) throw new ValidationError("Request not found.");
  const d = JSON.parse(row.input ?? "{}") as Record<string, unknown>;
  if (d.reply) throw new ValidationError("This request already has a reply.");
  await db.aiAction.update({ where: { id: row.id }, data: { input: JSON.stringify({ ...d, reply, repliedBy: actor.name }), status: "approved", approvedBy: actor.id, decidedAt: new Date() } });
  await audit(db, actor, "reply", "portal_inbox", row.id, `chars=${reply.length}`);
}

export async function markHandled(actor: Actor, id: string) {
  assertCan(actor.role, "patient.read");
  const db = getDb();
  const done = await db.aiAction.updateMany({ where: { id, feature: { in: [REQUEST_FEATURE, ESCALATION_FEATURE] }, status: "suggested" }, data: { status: "approved", approvedBy: actor.id, decidedAt: new Date() } });
  if (done.count === 0) throw new ValidationError("Already handled or not found.");
  await audit(db, actor, "handle", "portal_inbox", id);
}
