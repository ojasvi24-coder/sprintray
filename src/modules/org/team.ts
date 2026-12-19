import { randomBytes } from "node:crypto";
import { assertCan, type Role } from "@/lib/permissions";
import { audit, changes, created, type Actor } from "@/server/audit";
import { getDb } from "@/server/db";
import { id as idSchema, parse, ValidationError } from "@/server/validate";
import { hashToken, INVITE_DAYS, inviteSchema } from "./signup";

export async function listTeam(actor: Actor) {
  assertCan(actor.role, "team.manage");
  const db = getDb();
  const [users, invitations] = await Promise.all([
    db.user.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }], select: { id: true, name: true, email: true, role: true, active: true } }),
    db.invitation.findMany({ where: { acceptedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" }, select: { id: true, email: true, role: true, expiresAt: true } }),
  ]);
  return { users, invitations };
}

/** Creates an invitation and returns the one-time link. The token is never stored, only its hash. */
export async function invite(actor: Actor, raw: unknown, origin: string) {
  assertCan(actor.role, "team.manage");
  const parsed = inviteSchema.safeParse(raw);
  if (!parsed.success) throw new ValidationError(parsed.error.issues[0]?.message ?? "Check the form.");
  const db = getDb();
  if (await db.user.findUnique({ where: { email: parsed.data.email }, select: { id: true } })) throw new ValidationError("Someone with that email already has an account.");
  const me = await db.user.findUniqueOrThrow({ where: { id: actor.id }, select: { practiceId: true } });
  const token = randomBytes(32).toString("base64url");
  const row = await db.invitation.create({ data: { practiceId: me.practiceId, email: parsed.data.email, role: parsed.data.role, tokenHash: hashToken(token), invitedBy: actor.id, expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000) } });
  await audit(db, actor, "invitation.create", "invitation", row.id, parsed.data.role, created({ email: parsed.data.email, role: parsed.data.role }));
  return { link: `${origin}/invite/${token}`, expiresDays: INVITE_DAYS };
}

export async function revokeInvitation(actor: Actor, invitationId: string) {
  assertCan(actor.role, "team.manage");
  const db = getDb();
  const done = await db.invitation.deleteMany({ where: { id: parse(idSchema, invitationId), acceptedAt: null } });
  if (done.count) await audit(db, actor, "invitation.revoke", "invitation", invitationId);
}

export async function changeRole(actor: Actor, userId: string, role: Role) {
  assertCan(actor.role, "team.manage");
  const db = getDb();
  const u = await db.user.findUnique({ where: { id: parse(idSchema, userId) } });
  if (!u) throw new ValidationError("User not found.");
  if (u.id === actor.id) throw new ValidationError("You cannot change your own role.");
  if (u.role === "ADMIN" && role !== "ADMIN" && (await db.user.count({ where: { role: "ADMIN", active: true } })) <= 1) throw new ValidationError("The practice needs at least one administrator.");
  await db.user.update({ where: { id: u.id }, data: { role } });
  await audit(db, actor, "user.role", "user", u.id, undefined, changes({ role: u.role }, { role }));
}

export async function setActive(actor: Actor, userId: string, active: boolean) {
  assertCan(actor.role, "team.manage");
  const db = getDb();
  const u = await db.user.findUnique({ where: { id: parse(idSchema, userId) } });
  if (!u) throw new ValidationError("User not found.");
  if (u.id === actor.id) throw new ValidationError("You cannot deactivate yourself.");
  if (!active && u.role === "ADMIN" && (await db.user.count({ where: { role: "ADMIN", active: true } })) <= 1) throw new ValidationError("The practice needs at least one administrator.");
  await db.user.update({ where: { id: u.id }, data: { active } });
  await audit(db, actor, active ? "user.activate" : "user.deactivate", "user", u.id);
}
