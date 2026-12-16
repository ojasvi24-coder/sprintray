import { and, eq, gte, lt } from "drizzle-orm";
import { getDb } from "@/db/client";
import { appointments, operatories, patients, providers } from "@/db/schema";
import { audit, type Actor } from "@/auth/audit";
import { assertCan, can } from "@/auth/permissions";
import { latestSnapshots, snapshotIssues } from "@/data/eligibility";
import { findConflict } from "@/domain/schedule";
import { ValidationError } from "@/data/chart";

const isUpcoming = (iso: string) => new Date(iso).getTime() > Date.now() - 12 * 3600_000;

/** Appointments from 10 days back to 20 days ahead; the board filters to the chosen day in the browser. */
export async function getScheduleWindow(actor: Actor) {
  const now = Date.now();
  const fromIso = new Date(now - 10 * 864e5).toISOString(), toIso = new Date(now + 20 * 864e5).toISOString();
  assertCan(actor.role, "patient.read");
  const db = getDb();
  const ops = await db.select().from(operatories).orderBy(operatories.id);
  const pr = await db.select().from(providers);
  const rows = await db.select({ a: appointments, f: patients.firstName, l: patients.lastName }).from(appointments)
    .innerJoin(patients, eq(patients.id, appointments.patientId)).where(and(gte(appointments.startsAt, fromIso), lt(appointments.startsAt, toIso)));
  const benefits = can(actor.role, "patient.insurance.read") ? await latestSnapshots(db, [...new Set(rows.map((r) => r.a.patientId))]) : new Map();
  const badge = (patientId: string) => { const s = benefits.get(patientId); return s && s.status !== "verified" ? snapshotIssues(s)[0] ?? "Check benefits" : null; };
  await audit(db, actor, "read", "schedule", undefined, `rows=${rows.length}`);
  return {
    operatories: ops.map((o) => ({ id: o.id, name: o.name })),
    providers: Object.fromEntries(pr.map((p) => [p.id, p.name])),
    appointments: rows.map(({ a, f, l }) => ({ id: a.id, patientId: a.patientId, patient: `${f} ${l}`, providerId: a.providerId, operatoryId: a.operatoryId, startsAt: a.startsAt, endsAt: a.endsAt, kind: a.kind, status: a.status, caseId: a.caseId, benefitAlert: isUpcoming(a.startsAt) ? badge(a.patientId) : null })),
  };
}

export async function moveAppointment(actor: Actor, id: string, operatoryId: string, startsAtIso: string) {
  assertCan(actor.role, "schedule.write");
  const db = getDb();
  const [appt] = await db.select().from(appointments).where(eq(appointments.id, id));
  if (!appt) throw new ValidationError("Appointment not found");
  if (["completed", "in_progress", "cancelled", "no_show", "rescheduled"].includes(appt.status)) throw new ValidationError("This appointment can no longer be moved.");
  const [op] = await db.select().from(operatories).where(eq(operatories.id, operatoryId));
  if (!op) throw new ValidationError("Unknown operatory");
  const start = new Date(startsAtIso);
  if (Number.isNaN(start.getTime())) throw new ValidationError("Invalid time");
  const dur = new Date(appt.endsAt).getTime() - new Date(appt.startsAt).getTime();
  const cand = { id, operatoryId, providerId: appt.providerId, startsAt: start.toISOString(), endsAt: new Date(start.getTime() + dur).toISOString(), status: appt.status };
  const dayStart = new Date(start); dayStart.setUTCDate(dayStart.getUTCDate() - 1);
  const dayEnd = new Date(start); dayEnd.setUTCDate(dayEnd.getUTCDate() + 2);
  const others = await db.select().from(appointments).where(and(gte(appointments.startsAt, dayStart.toISOString()), lt(appointments.startsAt, dayEnd.toISOString())));
  const c = findConflict(others, cand);
  if (c) throw new ValidationError(c.reason === "operatory" ? `${op.name} is already booked then.` : "That provider is already booked then.");
  await db.update(appointments).set({ operatoryId, startsAt: cand.startsAt, endsAt: cand.endsAt }).where(eq(appointments.id, id));
  await audit(db, actor, "write", "appointment", id, `op=${operatoryId} start=${cand.startsAt}`);
  return { from: { operatoryId: appt.operatoryId, startsAt: appt.startsAt } };
}
