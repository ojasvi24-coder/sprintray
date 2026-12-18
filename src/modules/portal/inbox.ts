import { assertCan } from "@/lib/permissions";
import { audit, type Actor } from "@/server/audit";
import { getDb } from "@/server/db";
import { getTimeZone } from "@/server/practice";
import { ValidationError } from "@/server/validate";
import { ESCALATION_FEATURE, REQUEST_FEATURE, type Line } from "./server";

export interface InboxItem { id: string; kind: "escalation" | "new_appointment" | "reschedule"; title: string; patient: { id: string; name: string } | null; note: string; transcript: Line[]; at: string; handled: boolean }

/** Portal requests and escalations for staff. Transcript text is shown as plain text. */
export async function listInbox(actor: Actor): Promise<{ items: InboxItem[]; open: number; tz: string }> {
  assertCan(actor.role, "patient.read");
  const db = getDb();
  const rows = await db.aiAction.findMany({ where: { feature: { in: [REQUEST_FEATURE, ESCALATION_FEATURE] } }, orderBy: { at: "desc" }, take: 50 });
  const parsed = rows.map((r) => ({ r, d: JSON.parse(r.input ?? "{}") as { kind?: string; patientId?: string | null; note?: string; reason?: string; transcript?: Line[] } }));
  const ids = [...new Set(parsed.map((p) => p.d.patientId).filter((x): x is string => !!x))];
  const people = await db.patient.findMany({ where: { id: { in: ids } }, select: { id: true, firstName: true, lastName: true } });
  await audit(db, actor, "read", "portal_inbox", undefined, `n=${rows.length}`);
  const items = parsed.map(({ r, d }): InboxItem => {
    const p = people.find((x) => x.id === d.patientId);
    const kind = r.feature === ESCALATION_FEATURE ? "escalation" : d.kind === "reschedule" ? "reschedule" : "new_appointment";
    return { id: r.id, kind, title: kind === "escalation" ? "Escalated chat" : kind === "reschedule" ? "Reschedule request" : "Appointment request", patient: p ? { id: p.id, name: `${p.firstName} ${p.lastName}` } : null, note: d.note ?? d.reason ?? "", transcript: d.transcript ?? [], at: r.at.toISOString(), handled: r.status !== "suggested" };
  });
  return { items, open: items.filter((i) => !i.handled).length, tz: await getTimeZone() };
}

export async function markHandled(actor: Actor, id: string) {
  assertCan(actor.role, "patient.read");
  const db = getDb();
  const done = await db.aiAction.updateMany({ where: { id, feature: { in: [REQUEST_FEATURE, ESCALATION_FEATURE] }, status: "suggested" }, data: { status: "approved", approvedBy: actor.id, decidedAt: new Date() } });
  if (done.count === 0) throw new ValidationError("Already handled or not found.");
  await audit(db, actor, "handle", "portal_inbox", id);
}
