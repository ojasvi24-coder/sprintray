export type Role = "dentist" | "front_desk" | "lab_tech" | "manager";
export type Permission =
  | "patient.read" | "patient.medical.read" | "patient.insurance.read" | "chart.write" | "schedule.write"
  | "case.read" | "case.advance" | "queue.manage" | "billing.read" | "billing.write" | "ai.approve" | "audit.read" | "eligibility.verify";

const P: Record<Role, Permission[]> = {
  dentist: ["patient.read", "patient.medical.read", "patient.insurance.read", "chart.write", "schedule.write", "case.read", "case.advance", "billing.read", "ai.approve", "eligibility.verify"],
  front_desk: ["patient.read", "patient.insurance.read", "schedule.write", "case.read", "billing.read", "billing.write", "eligibility.verify"],
  lab_tech: ["patient.read", "case.read", "case.advance", "queue.manage"],
  manager: ["patient.read", "patient.insurance.read", "case.read", "billing.read", "billing.write", "audit.read", "eligibility.verify"],
};
export const can = (role: Role, perm: Permission) => P[role].includes(perm);
export class ForbiddenError extends Error { constructor(public perm: Permission) { super(`Forbidden: ${perm}`); } }
export function assertCan(role: Role, perm: Permission) { if (!can(role, perm)) throw new ForbiddenError(perm); }
