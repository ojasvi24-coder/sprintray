import { z } from "zod";
import { assertCan, can } from "@/lib/permissions";
import { audit, changes, type Actor } from "./audit";
import { getDb } from "./db";
import { latestSnapshots, snapshotIssues } from "./eligibility";
import { getTimeZone } from "./practice";
import { id as idSchema, parse, ValidationError } from "./validate";
import type { AppointmentStatus } from "@/generated/prisma/enums";

/** The names the schedule UI styles by. */
const UI_STATUS: Record<AppointmentStatus, string> = {
  SCHEDULED: "scheduled", CONFIRMED: "confirmed", CHECKED_IN: "checked_in", IN_PROGRESS: "in_progress", COMPLETED: "completed", CANCELLED: "cancelled", MISSED: "no_show",
};
const INACTIVE: AppointmentStatus[] = ["CANCELLED", "MISSED"];
const isUpcoming = (at: Date) => at.getTime() > Date.now() - 12 * 3600_000;

/** Appointments from 10 days back to 20 days ahead; the board filters to the chosen day. */
export async function getScheduleWindow(actor: Actor) {
  assertCan(actor.role, "schedule.read");
  const db = getDb(), now = Date.now();
  const ops = await db.operatory.findMany({ orderBy: { sortOrder: "asc" } });
  const providers = await db.provider.findMany();
  const rows = await db.appointment.findMany({
    where: { deletedAt: null, startsAt: { gte: new Date(now - 10 * 864e5), lt: new Date(now + 20 * 864e5) } },
    orderBy: { startsAt: "asc" }, include: { patient: { select: { firstName: true, lastName: true } }, cases: { select: { id: true }, take: 1 } },
  });
  const benefits = can(actor.role, "patient.insurance.read") ? await latestSnapshots(db, [...new Set(rows.map((r) => r.patientId))]) : null;
  const badge = (patientId: string) => { const s = benefits?.get(patientId); return s && s.status !== "verified" ? snapshotIssues(s)[0] ?? "Check benefits" : null; };
  await audit(db, actor, "read", "schedule", undefined, `rows=${rows.length}`);
  return {
    timeZone: await getTimeZone(),
    operatories: ops.map((o) => ({ id: o.id, name: o.name })),
    providers: Object.fromEntries(providers.map((p) => [p.id, p.name])),
    appointments: rows.map((a) => ({
      id: a.id, patientId: a.patientId, patient: `${a.patient.firstName} ${a.patient.lastName}`, providerId: a.providerId, operatoryId: a.operatoryId,
      startsAt: a.startsAt.toISOString(), endsAt: a.endsAt.toISOString(), kind: a.kind, status: UI_STATUS[a.status], caseId: a.cases[0]?.id ?? null,
      benefitAlert: isUpcoming(a.startsAt) ? badge(a.patientId) : null,
    })),
  };
}

const moveInput = z.object({ id: idSchema, operatoryId: idSchema, startsAt: z.iso.datetime({ error: "Invalid time" }) });
const taken = (what: "operatory" | "provider", name: string) => new ValidationError(what === "operatory" ? `${name} is already booked then.` : "That provider is already booked then.");

export async function moveAppointment(actor: Actor, id: string, operatoryId: string, startsAtIso: string) {
  assertCan(actor.role, "schedule.write");
  const input = parse(moveInput, { id, operatoryId, startsAt: startsAtIso });
  const db = getDb();
  const appt = await db.appointment.findFirst({ where: { id: input.id, deletedAt: null } });
  if (!appt) throw new ValidationError("Appointment not found");
  if (["COMPLETED", "IN_PROGRESS", ...INACTIVE].includes(appt.status)) throw new ValidationError("This appointment can no longer be moved.");
  const op = await db.operatory.findUnique({ where: { id: input.operatoryId } });
  if (!op) throw new ValidationError("Unknown operatory");
  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(startsAt.getTime() + (appt.endsAt.getTime() - appt.startsAt.getTime()));

  const clash = await db.appointment.findFirst({
    where: { id: { not: appt.id }, deletedAt: null, status: { notIn: INACTIVE }, startsAt: { lt: endsAt }, endsAt: { gt: startsAt }, OR: [{ operatoryId: op.id }, { providerId: appt.providerId }] },
  });
  if (clash) throw taken(clash.operatoryId === op.id ? "operatory" : "provider", op.name);
  try {
    await db.appointment.update({ where: { id: appt.id }, data: { operatoryId: op.id, startsAt, endsAt } });
  } catch (e) {
    // Someone else booked the slot between the check and the write; the database constraint stopped it.
    const text = e instanceof Error ? `${e.message} ${JSON.stringify(e)}` : "";
    if (text.includes("no_overlap") || text.includes("23P01")) throw taken(text.includes("provider_no_overlap") ? "provider" : "operatory", op.name);
    throw e;
  }
  await audit(db, actor, "update", "appointment", appt.id, undefined, changes(
    { operatoryId: appt.operatoryId, startsAt: appt.startsAt, endsAt: appt.endsAt }, { operatoryId: op.id, startsAt, endsAt }));
  return { from: { operatoryId: appt.operatoryId, startsAt: appt.startsAt.toISOString() } };
}

/** The visit flow. Each status lists the ones it can move to; anything else is refused. */
export const NEXT_STATUS: Record<AppointmentStatus, AppointmentStatus[]> = {
  SCHEDULED: ["CONFIRMED", "CHECKED_IN", "CANCELLED", "MISSED"],
  CONFIRMED: ["CHECKED_IN", "CANCELLED", "MISSED"],
  CHECKED_IN: ["IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["COMPLETED"],
  COMPLETED: [], CANCELLED: [], MISSED: [],
};

export async function setAppointmentStatus(actor: Actor, id: string, status: string) {
  assertCan(actor.role, "schedule.write");
  const to = parse(z.enum(["CONFIRMED", "CHECKED_IN", "IN_PROGRESS", "COMPLETED", "CANCELLED", "MISSED"], { error: "Unknown status" }), status) as AppointmentStatus;
  const db = getDb();
  const appt = await db.appointment.findFirst({ where: { id: parse(idSchema, id), deletedAt: null } });
  if (!appt) throw new ValidationError("Appointment not found");
  if (!NEXT_STATUS[appt.status].includes(to)) throw new ValidationError(`A visit that is ${appt.status.toLowerCase().replace("_", " ")} cannot become ${to.toLowerCase().replace("_", " ")}.`);
  const moved = await db.appointment.updateMany({ where: { id: appt.id, status: appt.status }, data: { status: to } });
  if (!moved.count) throw new ValidationError("This visit changed while you were looking at it. Refresh and try again.");
  await audit(db, actor, "update", "appointment", appt.id, `status ${appt.status} to ${to}`, changes({ status: appt.status }, { status: to }));
  return { status: UI_STATUS[to] };
}
