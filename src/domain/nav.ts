import { can, type Permission, type Role } from "@/lib/permissions";

export interface NavItem { id: string; label: string; href: string; goKey: string }

/** Screens this role can open. Shared by the nav bar, the palette and the shortcut sheet. */
export function navFor(role: Role, homePath: string): NavItem[] {
  const item = (perm: Permission, id: string, label: string, href: string, goKey: string) => (can(role, perm) ? { id, label, href, goKey } : null);
  return [
    { id: "today", label: "Today", href: homePath, goKey: "t" },
    item("patient.read", "patients", "Patients", "/patients", "p"),
    item("schedule.read", "schedule", "Schedule", "/schedule", "s"),
    item("case.read", "cases", "Cases", "/cases", "c"),
    item("billing.read", "claims", "Claims", "/claims", "l"),
    item("audit.read", "audit", "Audit log", "/admin/audit", "a"),
  ].filter((i): i is NavItem => i !== null);
}
