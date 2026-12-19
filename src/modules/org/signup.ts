import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { audit } from "@/server/audit";
import { getDb } from "@/server/db";
import { runUnscoped, runWithPractice } from "@/server/tenancy";
import { ValidationError } from "@/server/validate";

const COMMON = new Set(["password", "password1234", "123456789012", "qwertyuiop12", "letmein12345", "welcome12345", "administrator"]);

export const passwordSchema = z.string().min(12, "Use at least 12 characters.").max(128, "Use at most 128 characters.")
  .refine((p) => !COMMON.has(p.toLowerCase()), "That password is too common.")
  .refine((p) => new Set(p).size >= 5, "Use a more varied password.");

export const timeZoneSchema = z.string().refine((tz) => { try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return true; } catch { return false; } }, "Choose a valid time zone.");

export const signupSchema = z.object({
  practiceName: z.string().trim().min(2, "Enter the practice name.").max(80),
  timeZone: timeZoneSchema,
  name: z.string().trim().min(2, "Enter your name.").max(80),
  email: z.email("Enter a valid email address.").max(200).transform((e) => e.toLowerCase()),
  password: passwordSchema,
});
export type SignupInput = z.input<typeof signupSchema>;

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "practice";

/** Creates a new practice with its first user, who becomes the administrator. The practice starts empty. */
export async function createPractice(raw: unknown) {
  const parsed = signupSchema.safeParse(raw);
  if (!parsed.success) throw new ValidationError(parsed.error.issues[0]?.message ?? "Check the form.");
  const input = parsed.data;
  const db = getDb();
  const passwordHash = await bcrypt.hash(input.password, 12);
  const result = await runUnscoped(async () => {
    if (await db.user.findUnique({ where: { email: input.email }, select: { id: true } })) throw new ValidationError("An account with that email already exists. Sign in instead.");
    let slug = slugify(input.practiceName);
    if (await db.practice.findUnique({ where: { slug } })) slug = `${slug}-${randomBytes(3).toString("hex")}`;
    return db.$transaction(async (tx) => {
      const practice = await tx.practice.create({ data: { name: input.practiceName, timeZone: input.timeZone, slug } });
      const user = await tx.user.create({ data: { practiceId: practice.id, email: input.email, passwordHash, name: input.name, role: "ADMIN", homePath: "/manager" } });
      return { practiceId: practice.id, userId: user.id };
    });
  });
  await runWithPractice(result.practiceId, () => audit(getDb(), { id: result.userId, role: "ADMIN", name: input.name }, "practice.create", "practice", result.practiceId));
  return result;
}

// ---- invitations ----

export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");
export const INVITE_DAYS = 7;

export const inviteSchema = z.object({
  email: z.email("Enter a valid email address.").max(200).transform((e) => e.toLowerCase()),
  role: z.enum(["DENTIST", "HYGIENIST", "FRONT_DESK", "LAB_TECH", "ADMIN"]),
});

/** Looks an invitation up by its secret token. Runs outside any practice because the invitee has no account yet. */
export async function findInvitation(token: string, now = new Date()) {
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(token)) return null;
  const inv = await runUnscoped(() => getDb().invitation.findUnique({ where: { tokenHash: hashToken(token) }, include: { practice: { select: { name: true } } } }));
  if (!inv || inv.acceptedAt || inv.expiresAt <= now) return null;
  return inv;
}

const HOME: Record<string, string> = { DENTIST: "/dentist", HYGIENIST: "/dentist", FRONT_DESK: "/front-desk", LAB_TECH: "/lab", ADMIN: "/manager" };

export async function acceptInvitation(token: string, raw: { name: unknown; password: unknown }, now = new Date()) {
  const inv = await findInvitation(token, now);
  if (!inv) throw new ValidationError("This invitation is not valid any more. Ask your administrator for a new one.");
  const parsed = z.object({ name: z.string().trim().min(2, "Enter your name.").max(80), password: passwordSchema }).safeParse(raw);
  if (!parsed.success) throw new ValidationError(parsed.error.issues[0]?.message ?? "Check the form.");
  const db = getDb();
  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  const user = await runUnscoped(async () => {
    if (await db.user.findUnique({ where: { email: inv.email }, select: { id: true } })) throw new ValidationError("An account with that email already exists. Sign in instead.");
    return db.$transaction(async (tx) => {
      const claimed = await tx.invitation.updateMany({ where: { id: inv.id, acceptedAt: null }, data: { acceptedAt: now } });
      if (claimed.count !== 1) throw new ValidationError("This invitation was already used.");
      return tx.user.create({ data: { practiceId: inv.practiceId, email: inv.email, passwordHash, name: parsed.data.name, role: inv.role, homePath: HOME[inv.role] } });
    });
  });
  await runWithPractice(inv.practiceId, () => audit(getDb(), { id: user.id, role: user.role, name: user.name }, "invitation.accept", "user", user.id));
  return { email: inv.email, homePath: HOME[inv.role] };
}
