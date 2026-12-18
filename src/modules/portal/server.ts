import { createHash } from "node:crypto";
import { formatDateTime } from "@/domain/time";
import { getDb } from "@/server/db";
import { audit, type Actor } from "@/server/audit";
import { getTimeZone } from "@/server/practice";
import type { Role } from "@/lib/permissions";

export const portalActor = (patientId: string): Actor => ({ id: `portal:${patientId}`, role: "PATIENT" as unknown as Role, name: "Patient portal" });
export const REQUEST_FEATURE = "portal.request";
export const ESCALATION_FEATURE = "portal.escalation";

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/** Last name plus birth date. Both are synthetic in this demo. Returns the patient id or null, with no hint about which part failed. */
export async function verifyPatient(lastName: string, birthDate: string): Promise<string | null> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || lastName.length < 2 || lastName.length > 60) return null;
  const rows = await getDb().patient.findMany({ where: { birthDate, deletedAt: null, lastName: { equals: lastName.trim(), mode: "insensitive" } }, select: { id: true, lastName: true }, take: 2 });
  const match = rows.filter((r) => norm(r.lastName) === norm(lastName));
  return match.length === 1 ? match[0].id : null; // an ambiguous match is refused rather than guessed
}

/** The patient's own upcoming appointments. This is the only chart data the portal can reach. */
export async function ownAppointments(patientId: string) {
  const tz = await getTimeZone();
  const rows = await getDb().appointment.findMany({ where: { patientId, deletedAt: null, startsAt: { gte: new Date() }, status: { notIn: ["CANCELLED", "MISSED", "COMPLETED"] } }, orderBy: { startsAt: "asc" }, take: 5, select: { id: true, startsAt: true, kind: true } });
  await audit(getDb(), portalActor(patientId), "read", "own_appointments", patientId, `n=${rows.length}`);
  return rows.map((r) => ({ id: r.id, when: formatDateTime(r.startsAt, tz), kind: r.kind }));
}

export interface Line { who: "patient" | "bot"; text: string }

export async function createRequest(patientId: string, kind: "new_appointment" | "reschedule", note: string, appointmentId?: string) {
  const db = getDb();
  if (appointmentId) { // a reschedule may only name one of the patient's own appointments
    const own = await db.appointment.findFirst({ where: { id: appointmentId, patientId, deletedAt: null }, select: { id: true } });
    if (!own) appointmentId = undefined;
  }
  const input = JSON.stringify({ kind, patientId, appointmentId: appointmentId ?? null, note: note.slice(0, 300) });
  const row = await db.aiAction.create({ data: { feature: REQUEST_FEATURE, mode: "portal", inputHash: createHash("sha256").update(input).digest("hex").slice(0, 16), input, output: kind === "reschedule" ? "Reschedule request" : "Appointment request", status: "suggested", at: new Date() } });
  await audit(db, portalActor(patientId), "request", "portal_request", row.id, kind);
  return row.id;
}

/** Hands the conversation to staff with the transcript, so the patient never has to repeat themselves. */
export async function escalate(patientId: string | null, reason: string, transcript: Line[]) {
  const db = getDb();
  const input = JSON.stringify({ patientId, reason: reason.slice(0, 200), transcript: transcript.slice(-20).map((l) => ({ who: l.who, text: l.text.slice(0, 500) })) });
  const row = await db.aiAction.create({ data: { feature: ESCALATION_FEATURE, mode: "portal", inputHash: createHash("sha256").update(input).digest("hex").slice(0, 16), input, output: reason.slice(0, 200), status: "suggested", at: new Date() } });
  await audit(db, patientId ? portalActor(patientId) : { id: "portal:anonymous", role: "PATIENT" as unknown as Role, name: "Patient portal" }, "escalate", "portal_escalation", row.id, reason.slice(0, 80));
  return row.id;
}
