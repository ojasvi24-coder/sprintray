import { z } from "zod";
import { assertCan } from "@/lib/permissions";
import { agentActor } from "./agent";
import { audit, created, type Actor } from "./audit";
import { getDb } from "./db";
import { id as idSchema, parse, ValidationError } from "./validate";

const bookInput = z.object({
  patientId: idSchema, operatoryId: idSchema, providerId: idSchema,
  treatmentItemId: idSchema.optional(),
  startsAt: z.iso.datetime({ error: "Invalid time" }), minutes: z.number().int().min(15).max(240), kind: z.string().min(2).max(60),
});
export type BookInput = z.infer<typeof bookInput>;

/** Creates an appointment. Refuses when the operatory or the provider is busy. `via` records that an agent did the typing. */
export async function bookAppointment(actor: Actor, raw: unknown, via?: { agent: string; approvedBy: string }) {
  assertCan(actor.role, "schedule.write");
  const input = parse(bookInput, raw);
  const db = getDb();
  const startsAt = new Date(input.startsAt), endsAt = new Date(startsAt.getTime() + input.minutes * 60_000);
  if (startsAt.getTime() < Date.now() - 3600_000) throw new ValidationError("That time is in the past.");
  const [patient, op] = await Promise.all([db.patient.findFirst({ where: { id: input.patientId, deletedAt: null } }), db.operatory.findUnique({ where: { id: input.operatoryId } })]);
  if (!patient) throw new ValidationError("Patient not found");
  if (!op) throw new ValidationError("Unknown operatory");
  const clash = await db.appointment.findFirst({
    where: { deletedAt: null, status: { notIn: ["CANCELLED", "MISSED"] }, startsAt: { lt: endsAt }, endsAt: { gt: startsAt }, OR: [{ operatoryId: op.id }, { providerId: input.providerId }] },
  });
  if (clash) throw new ValidationError(clash.operatoryId === op.id ? `${op.name} is already booked then.` : "That provider is already booked then.");
  let item: { id: string; procedureTypeId: string } | null = null;
  if (input.treatmentItemId) {
    item = await db.treatmentItem.findFirst({ where: { id: input.treatmentItemId, patientId: patient.id, deletedAt: null }, select: { id: true, procedureTypeId: true } });
    if (!item) throw new ValidationError("That treatment plan item does not belong to this patient.");
  }
  const row = await db.appointment.create({ data: { practiceId: patient.practiceId, patientId: patient.id, providerId: input.providerId, operatoryId: op.id, startsAt, endsAt, kind: input.kind, status: "SCHEDULED", treatmentItemId: item?.id ?? null, procedureTypeId: item?.procedureTypeId ?? null } });
  await audit(db, via ? agentActor(actor) : actor, "create", "appointment", row.id, via ? `proposed by ${via.agent}, approved by ${via.approvedBy}` : undefined, created({ patientId: patient.id, operatoryId: op.id, startsAt, endsAt, kind: input.kind, treatmentItemId: item?.id ?? null }));
  return { id: row.id, startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() };
}
