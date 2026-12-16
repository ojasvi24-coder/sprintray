import { can, type Role } from "@/auth/permissions";

export interface NavItem { id: string; label: string; href: string; goKey: string }

/** Screens this role can open. Shared by the nav bar, the palette and the shortcut sheet. */
export function navFor(role: Role, homePath: string): NavItem[] {
  const items: (NavItem | null)[] = [
    { id: "today", label: "Today", href: homePath, goKey: "t" },
    { id: "patients", label: "Patients", href: "/patients", goKey: "p" },
    { id: "schedule", label: "Schedule", href: "/schedule", goKey: "s" },
    { id: "cases", label: "Cases", href: "/cases", goKey: "c" },
    can(role, "billing.read") ? { id: "claims", label: "Claims", href: "/claims", goKey: "l" } : null,
    can(role, "audit.read") ? { id: "audit", label: "Audit log", href: "/audit", goKey: "a" } : null,
  ];
  return items.filter((i): i is NavItem => i !== null);
}
