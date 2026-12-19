// Demo mode only: the role switcher is built from this practice's own providers, not from a fixed list of seeded names.
// A provider added in setup can be switched to; a demo login is made for it on first use. Real staff accounts are never
// offered, because switching to one would need its password.
import bcrypt from "bcryptjs";
import { DEMO_PASSWORD, demoMode } from "@/lib/demo";
import type { Role } from "@/lib/permissions";
import { getDb } from "./db";
import { ValidationError } from "./validate";

export interface SwitchOption { key: string; role: Role; name: string; label: string }

const HOME: Record<string, string> = { DENTIST: "/dentist", HYGIENIST: "/dentist", FRONT_DESK: "/front-desk", LAB_TECH: "/lab", ADMIN: "/manager" };
const roleHome = (r: Role) => HOME[r];
const isDemoEmail = (e: string) => e.endsWith("@demo.test");
const STAFF: { role: Role; label: string; name: string }[] = [
  { role: "FRONT_DESK", label: "Front desk", name: "Front desk (demo)" },
  { role: "LAB_TECH", label: "Lab technician", name: "Lab technician (demo)" },
  { role: "ADMIN", label: "Practice manager", name: "Practice manager (demo)" },
];

export async function switchOptions(practiceId: string): Promise<SwitchOption[]> {
  if (!demoMode()) return [];
  const db = getDb();
  const [providers, users] = await Promise.all([
    db.provider.findMany({ where: { practiceId }, include: { user: true }, orderBy: { name: "asc" } }),
    db.user.findMany({ where: { practiceId, active: true } }),
  ]);
  const out: SwitchOption[] = [];
  for (const p of providers) {
    if (p.kind !== "dentist" && p.kind !== "hygienist") continue;
    if (p.user && !isDemoEmail(p.user.email)) continue;
    out.push({ key: `provider:${p.id}`, role: p.kind === "dentist" ? "DENTIST" : "HYGIENIST", name: p.name, label: p.kind === "dentist" ? "Dentist" : "Hygienist" });
  }
  for (const s of STAFF) {
    const existing = users.find((u) => u.role === s.role && isDemoEmail(u.email));
    if (existing || !users.some((u) => u.role === s.role)) out.push({ key: `role:${s.role}`, role: s.role, name: existing?.name ?? s.name, label: s.label });
  }
  return out;
}

/** Finds or creates the demo login for a switcher option and returns the credentials to sign in with. */
export async function resolveSwitch(practiceId: string, key: string): Promise<{ email: string; homePath: string }> {
  if (!demoMode()) throw new ValidationError("Role switching is only available in demo mode.");
  const db = getDb();
  const hash = async () => bcrypt.hash(DEMO_PASSWORD, 10);
  if (key.startsWith("provider:")) {
    const p = await db.provider.findFirst({ where: { id: key.slice(9), practiceId }, include: { user: true } });
    if (!p || (p.kind !== "dentist" && p.kind !== "hygienist")) throw new ValidationError("That provider no longer exists.");
    if (p.user) { if (!isDemoEmail(p.user.email)) throw new ValidationError("That is a real account. Sign in with its password."); return { email: p.user.email, homePath: p.user.homePath }; }
    const role: Role = p.kind === "dentist" ? "DENTIST" : "HYGIENIST";
    const email = `demo-${p.id}@demo.test`;
    const user = await db.user.create({ data: { practiceId, email, passwordHash: await hash(), name: p.name, role, homePath: roleHome(role) } });
    await db.provider.update({ where: { id: p.id }, data: { userId: user.id } });
    return { email, homePath: user.homePath };
  }
  if (key.startsWith("role:")) {
    const s = STAFF.find((x) => x.role === key.slice(5));
    if (!s) throw new ValidationError("Unknown role.");
    const existing = await db.user.findFirst({ where: { practiceId, role: s.role, active: true, email: { endsWith: "@demo.test" } } });
    if (existing) return { email: existing.email, homePath: existing.homePath };
    if (await db.user.findFirst({ where: { practiceId, role: s.role } })) throw new ValidationError("This practice has a real account for that role.");
    const email = `demo-${s.role.toLowerCase()}-${practiceId}@demo.test`;
    const user = await db.user.create({ data: { practiceId, email, passwordHash: await hash(), name: s.name, role: s.role, homePath: roleHome(s.role) } });
    return { email, homePath: user.homePath };
  }
  throw new ValidationError("Unknown option.");
}
