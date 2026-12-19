import { z } from "zod";
import { assertCan } from "@/lib/permissions";
import { agentActor } from "./agent";
import { audit, created, type Actor } from "./audit";
import { getDb } from "./db";
import { formatTime, zonedParts, zonedToUtc } from "@/domain/time";
import { getTimeZone } from "./practice";
import { id as idSchema, parse, ValidationError } from "./validate";

/** A booking that cannot happen because the chair or provider is busy. Says who and when, and where the next free slot starts. */
export class BookingConflict extends ValidationError {
  constructor(message: string, readonly next: { startsAt: string; time: string; label: string } | null) { super(message); }
}

const CLOSE_MIN = 18 * 60;
const SNAP = 15;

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
  if (clash) throw await conflictFor(db, clash, op, input, startsAt, endsAt);
  let item: { id: string; procedureTypeId: string } | null = null;
  if (input.treatmentItemId) {
    item = await db.treatmentItem.findFirst({ where: { id: input.treatmentItemId, patientId: patient.id, deletedAt: null }, select: { id: true, procedureTypeId: true } });
    if (!item) throw new ValidationError("That treatment plan item does not belong to this patient.");
  }
  const row = await db.appointment.create({ data: { practiceId: patient.practiceId, patientId: patient.id, providerId: input.providerId, operatoryId: op.id, startsAt, endsAt, kind: input.kind, status: "SCHEDULED", treatmentItemId: item?.id ?? null, procedureTypeId: item?.procedureTypeId ?? null } });
  await audit(db, via ? agentActor(actor) : actor, "create", "appointment", row.id, via ? `proposed by ${via.agent}, approved by ${via.approvedBy}` : undefined, created({ patientId: patient.id, operatoryId: op.id, startsAt, endsAt, kind: input.kind, treatmentItemId: item?.id ?? null }));
  return { id: row.id, startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() };
}

type Db = ReturnType<typeof getDb>;
async function conflictFor(db: Db, clash: { operatoryId: string; providerId: string; startsAt: Date; endsAt: Date; patientId: string }, op: { id: string; name: string }, input: BookInput, startsAt: Date, endsAt: Date) {
  const tz = await getTimeZone();
  const who = await db.patient.findFirst({ where: { id: clash.patientId }, select: { firstName: true, lastName: true } });
  const byChair = clash.operatoryId === op.id;
  const what = byChair ? op.name : "That provider";
  const base = `${what} is booked ${formatTime(clash.startsAt, tz)} to ${formatTime(clash.endsAt, tz)}${who ? ` with ${who.firstName} ${who.lastName}` : ""}.`;
  const length = endsAt.getTime() - startsAt.getTime();
  // Walk forward in quarter hours from the end of the clashing visit until the chair and the provider are both free for the whole length.
  const day = zonedParts(startsAt, tz).date;
  let min = Math.ceil(zonedParts(clash.endsAt, tz).minutes / SNAP) * SNAP;
  let next: BookingConflict["next"] = null;
  while (min + length / 60_000 <= CLOSE_MIN) {
    const s = zonedToUtc(day, min, tz), e = new Date(s.getTime() + length);
    const busy = await db.appointment.findFirst({ where: { deletedAt: null, status: { notIn: ["CANCELLED", "MISSED"] }, startsAt: { lt: e }, endsAt: { gt: s }, OR: [{ operatoryId: op.id }, { providerId: input.providerId }] }, select: { endsAt: true } });
    if (!busy) { next = { startsAt: s.toISOString(), time: `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`, label: formatTime(s, tz) }; break; }
    min = Math.max(min + SNAP, Math.ceil(zonedParts(busy.endsAt, tz).minutes / SNAP) * SNAP);
  }
  return new BookingConflict(next ? `${base} Next free slot: ${next.label}.` : `${base} No free slot is left that day.`, next);
}
