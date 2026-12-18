import { assertCan } from "@/lib/permissions";
import { audit, type Actor } from "@/server/audit";
import { getDb } from "@/server/db";
import { getTimeZone } from "@/server/practice";
import { formatDateTime } from "@/domain/time";
import { usd } from "@/domain/money";
import { getTemplate, render } from "./templates";

export interface Recipient { patientId: string; name: string; reason: string; templateId: "reminder" | "recall" | "balance"; fields: Record<string, string> }

/** People worth contacting today: visits in the next two days, recalls due, open balances. */
export async function suggestedRecipients(actor: Actor, now = new Date()): Promise<Recipient[]> {
  assertCan(actor.role, "schedule.write");
  const db = getDb(); const tz = await getTimeZone();
  const practice = (await db.practice.findFirst({ select: { name: true } }))?.name ?? "the practice";
  const out: Recipient[] = [];
  const appts = await db.appointment.findMany({ where: { deletedAt: null, status: { in: ["SCHEDULED", "CONFIRMED"] }, startsAt: { gte: now, lt: new Date(now.getTime() + 2 * 86400_000) } }, include: { patient: { select: { id: true, firstName: true, lastName: true } } }, orderBy: { startsAt: "asc" }, take: 8 });
  for (const a of appts) out.push({ patientId: a.patientId, name: `${a.patient.firstName} ${a.patient.lastName}`, reason: `${a.kind}, ${formatDateTime(a.startsAt, tz)}`, templateId: "reminder", fields: { first: a.patient.firstName, practice, kind: a.kind.toLowerCase(), when: formatDateTime(a.startsAt, tz) } });
  const recalls = await db.recall.findMany({ where: { status: "due" }, include: { patient: { select: { id: true, firstName: true, lastName: true } } }, orderBy: { dueDate: "asc" }, take: 6 });
  for (const r of recalls) out.push({ patientId: r.patientId, name: `${r.patient.firstName} ${r.patient.lastName}`, reason: `${r.kind} due ${r.dueDate}`, templateId: "recall", fields: { first: r.patient.firstName, practice, kind: r.kind.toLowerCase() } });
  const bal = await db.ledgerEntry.groupBy({ by: ["patientId"], _sum: { amountCents: true } });
  const owing = bal.filter((b) => (b._sum.amountCents ?? 0) > 0).sort((a, b) => (b._sum.amountCents ?? 0) - (a._sum.amountCents ?? 0)).slice(0, 4);
  if (owing.length) {
    const pts = await db.patient.findMany({ where: { id: { in: owing.map((o) => o.patientId) } }, select: { id: true, firstName: true, lastName: true } });
    for (const o of owing) { const p = pts.find((x) => x.id === o.patientId); if (p) out.push({ patientId: p.id, name: `${p.firstName} ${p.lastName}`, reason: `Balance ${usd(o._sum.amountCents ?? 0)}`, templateId: "balance", fields: { first: p.firstName, practice, amount: usd(o._sum.amountCents ?? 0) } }); }
  }
  return out;
}

export const previewFor = (r: Recipient) => { const t = getTemplate(r.templateId)!; return { channel: t.channel, name: t.name, text: render(t, r.fields) }; };

/** Simulated send. Records the attempt in the audit log, never contacts anyone. */
export async function simulateSend(actor: Actor, patientId: string, templateId: string) {
  assertCan(actor.role, "schedule.write");
  const t = getTemplate(templateId);
  if (!t) throw new Error("Unknown template");
  await audit(getDb(), actor, "comms.simulated_send", "Patient", patientId, `${t.id} via ${t.channel} (demo mode, nothing was sent)`);
}

export async function recentSends(actor: Actor) {
  assertCan(actor.role, "schedule.read");
  return getDb().auditLog.findMany({ where: { action: "comms.simulated_send" }, orderBy: { at: "desc" }, take: 8 });
}
