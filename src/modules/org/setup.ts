import { z } from "zod";
import { assertCan } from "@/lib/permissions";
import { audit, created, type Actor } from "@/server/audit";
import { getDb } from "@/server/db";
import { id as idSchema, parse, ValidationError } from "@/server/validate";

const name = z.string().trim().min(1, "Enter a name.").max(60);
const providerInput = z.object({ name, kind: z.enum(["dentist", "hygienist"], { error: "Choose dentist or hygienist." }) });

export async function getSetup(actor: Actor) {
  assertCan(actor.role, "team.manage");
  const db = getDb();
  const [practice, operatories, providers] = await Promise.all([
    db.practice.findFirstOrThrow({ select: { name: true, timeZone: true, onboardedAt: true } }),
    db.operatory.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    db.provider.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, kind: true } }),
  ]);
  return { practice, operatories, providers };
}

export async function addOperatory(actor: Actor, raw: unknown) {
  assertCan(actor.role, "team.manage");
  const input = parse(z.object({ name }), raw);
  const db = getDb();
  if (await db.operatory.count({ where: { name: { equals: input.name, mode: "insensitive" } } })) throw new ValidationError("You already have a chair with that name.");
  const sortOrder = ((await db.operatory.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? 0) + 1;
  const row = await db.operatory.create({ data: { name: input.name, sortOrder } as never }); // practiceId is stamped by the data layer
  await audit(db, actor, "create", "operatory", row.id, undefined, created({ name: input.name }));
}

export async function addProvider(actor: Actor, raw: unknown) {
  assertCan(actor.role, "team.manage");
  const input = parse(providerInput, raw);
  const db = getDb();
  const row = await db.provider.create({ data: { name: input.name, kind: input.kind } as never });
  await audit(db, actor, "create", "provider", row.id, undefined, created(input));
}

export async function removeSetupItem(actor: Actor, kind: "operatory" | "provider", id: string) {
  assertCan(actor.role, "team.manage");
  const db = getDb();
  const rid = parse(idSchema, id);
  const used = kind === "operatory" ? await db.appointment.count({ where: { operatoryId: rid } }) : await db.appointment.count({ where: { providerId: rid } });
  if (used) throw new ValidationError("It has appointments, so it cannot be removed.");
  if (kind === "operatory") await db.operatory.deleteMany({ where: { id: rid } }); else await db.provider.deleteMany({ where: { id: rid } });
  await audit(db, actor, "delete", kind, rid);
}

/** Marks setup finished. Needs at least one chair and one provider, or nothing could be booked. */
export async function finishSetup(actor: Actor) {
  assertCan(actor.role, "team.manage");
  const s = await getSetup(actor);
  if (!s.operatories.length) throw new ValidationError("Add at least one chair first.");
  if (!s.providers.length) throw new ValidationError("Add at least one provider first.");
  const db = getDb();
  await db.practice.updateMany({ where: { onboardedAt: null }, data: { onboardedAt: new Date() } });
  await audit(db, actor, "practice.onboarded", "practice");
}
