/** The one permission map. Server code checks it; the UI only uses it to decide what to show. */
export const ROLES = ["DENTIST", "HYGIENIST", "FRONT_DESK", "LAB_TECH", "ADMIN"] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  "patient.read", "patient.demographics.write", "patient.medical.read", "patient.insurance.read",
  "chart.read", "notes.read", "clinical.write",
  "schedule.read", "schedule.write",
  "case.read", "case.advance", "queue.manage",
  "billing.read", "billing.write", "claim.clinical",
  "eligibility.verify", "ai.approve", "audit.read", "insights.read", "team.manage",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const MAP: Record<Role, readonly Permission[]> = {
  DENTIST: ["patient.read", "patient.medical.read", "patient.insurance.read", "chart.read", "notes.read", "clinical.write", "schedule.read", "schedule.write", "case.read", "case.advance", "billing.read", "claim.clinical", "eligibility.verify", "ai.approve", "insights.read"],
  HYGIENIST: ["patient.read", "patient.medical.read", "patient.insurance.read", "chart.read", "notes.read", "clinical.write", "schedule.read", "schedule.write", "case.read"],
  FRONT_DESK: ["patient.read", "patient.demographics.write", "patient.insurance.read", "chart.read", "schedule.read", "schedule.write", "case.read", "billing.read", "billing.write", "eligibility.verify", "insights.read"],
  LAB_TECH: ["case.read", "case.advance", "queue.manage"],
  ADMIN: PERMISSIONS,
};

export const can = (role: Role, perm: Permission) => MAP[role].includes(perm);

export class ForbiddenError extends Error {
  readonly status = 403;
  constructor(public perm: Permission) { super(`Forbidden: ${perm}`); }
}
export function assertCan(role: Role, perm: Permission) { if (!can(role, perm)) throw new ForbiddenError(perm); }

export const roleLabel = (r: Role) => r.toLowerCase().replace("_", " ").replace(/^./, (c) => c.toUpperCase());

/** Route prefixes that answer 403 before rendering. The data layer checks again. */
export const ROUTE_PERMISSIONS: readonly [string, Permission][] = [
  ["/patients", "patient.read"], ["/inbox", "patient.read"], ["/api/v1/patients", "patient.read"], ["/schedule", "schedule.read"], ["/claims", "billing.read"], ["/billing", "billing.read"], ["/fees", "billing.read"], ["/admin", "audit.read"], ["/insights", "insights.read"], ["/setup", "team.manage"], ["/comms", "schedule.write"],
];
export const routePermission = (path: string) => ROUTE_PERMISSIONS.find(([p]) => path === p || path.startsWith(`${p}/`))?.[1] ?? null;
