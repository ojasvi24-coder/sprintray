import { describe, expect, it } from "vitest";
import { assertCan, can, ForbiddenError, PERMISSIONS, ROLES, routePermission } from "./permissions";

describe("permission map", () => {
  it("lets the front desk schedule and edit demographics, never clinical notes", () => {
    expect(can("FRONT_DESK", "schedule.write")).toBe(true);
    expect(can("FRONT_DESK", "patient.demographics.write")).toBe(true);
    expect(can("FRONT_DESK", "notes.read")).toBe(false);
    expect(can("FRONT_DESK", "clinical.write")).toBe(false);
  });
  it("lets dentists and hygienists edit clinical data", () => {
    for (const role of ["DENTIST", "HYGIENIST"] as const) expect(can(role, "clinical.write")).toBe(true);
  });
  it("limits the lab to cases", () => {
    for (const p of PERMISSIONS) expect(can("LAB_TECH", p)).toBe(["case.read", "case.advance", "queue.manage"].includes(p));
  });
  it("gives the admin everything and keeps the audit log to the admin", () => {
    for (const p of PERMISSIONS) expect(can("ADMIN", p)).toBe(true);
    for (const role of ROLES) expect(can(role, "audit.read")).toBe(role === "ADMIN");
  });
  it("throws a 403 error on violation", () => {
    expect(() => assertCan("LAB_TECH", "notes.read")).toThrow(ForbiddenError);
    expect(new ForbiddenError("notes.read").status).toBe(403);
  });
  it("maps protected sections, without matching lookalike paths", () => {
    expect(routePermission("/admin/audit")).toBe("audit.read");
    expect(routePermission("/patients/abc")).toBe("patient.read");
    expect(routePermission("/patients-help")).toBeNull();
  });
});
