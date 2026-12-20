import { can, type Permission, type Role } from "@/lib/permissions";

export type NavGroup = "Overview" | "Clinical" | "Operations" | "Finance" | "Insights" | "Admin";
export const NAV_GROUPS: NavGroup[] = ["Overview", "Clinical", "Operations", "Finance", "Insights", "Admin"];
export interface NavItem { id: string; label: string; href: string; goKey: string; group: NavGroup }

/** Screens this role can open. Shared by the nav bar, the palette and the shortcut sheet. */
export function navFor(role: Role, homePath: string): NavItem[] {
  const item = (perm: Permission, id: string, label: string, href: string, goKey: string, group: NavGroup) => (can(role, perm) ? { id, label, href, goKey, group } : null);
  return [
    { id: "today", label: "Today", href: homePath, goKey: "t", group: "Overview" as NavGroup },
    item("patient.read", "start", "Start here", "/start", "h", "Overview"),
    item("patient.read", "patients", "Patients", "/patients", "p", "Clinical"),
    item("schedule.read", "schedule", "Schedule", "/schedule", "s", "Operations"),
    item("schedule.write", "comms", "Messages", "/comms", "m", "Operations"),
    item("patient.read", "inbox", "Inbox", "/inbox", "i", "Operations"),
    item("case.read", "cases", "Cases", "/cases", "c", "Clinical"),
    item("billing.read", "claims", "Claims", "/claims", "l", "Finance"),
    item("billing.read", "fees", "Fee schedule", "/fees", "f", "Finance"),
    item("billing.read", "aging", "Aging report", "/billing/aging", "g", "Finance"),
    item("insights.read", "insights", "Insights", "/insights", "n", "Insights"),
    item("team.manage", "team", "Team", "/admin/team", "u", "Admin"),
    item("audit.read", "audit", "Audit log", "/admin/audit", "a", "Admin"),
  ].filter((i): i is NavItem => i !== null);
}
