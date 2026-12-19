import { assertCan } from "@/lib/permissions";
import { zonedParts } from "@/domain/time";
import { audit, type Actor } from "./audit";
import { getDb } from "./db";
import { getTimeZone } from "./practice";

export interface RecallRow { id: string; patientId: string; patient: string; kind: string; dueDate: string; status: string; overdueDays: number }

/** Open recalls, most overdue first. The due date is compared on the practice's calendar. */
export async function listRecalls(actor: Actor, now = new Date()): Promise<RecallRow[]> {
  assertCan(actor.role, "schedule.read");
  const db = getDb();
  const today = zonedParts(now, await getTimeZone()).date;
  const rows = await db.recall.findMany({ where: { status: { in: ["due", "contacted"] } }, orderBy: { dueDate: "asc" }, take: 200, include: { patient: { select: { firstName: true, lastName: true } } } });
  await audit(db, actor, "read", "recall_list", undefined, `n=${rows.length}`);
  const day = (d: string) => Math.floor(Date.parse(`${d}T00:00:00Z`) / 864e5);
  return rows.map((r) => ({ id: r.id, patientId: r.patientId, patient: `${r.patient.firstName} ${r.patient.lastName}`, kind: r.kind, dueDate: r.dueDate, status: r.status, overdueDays: Math.max(0, day(today) - day(r.dueDate)) }));
}
