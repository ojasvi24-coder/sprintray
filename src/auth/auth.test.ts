import { describe, expect, it } from "vitest";
import { signToken, verifyToken } from "./token";
import { can, assertCan, ForbiddenError } from "./permissions";

describe("session token", () => {
  it("round trips", () => expect(verifyToken(signToken("u_dentist", 1000, "k", 0), "k", 500)).toBe("u_dentist"));
  it("rejects tampering, wrong key, expiry, junk", () => {
    const t = signToken("u_front", 1000, "k", 0);
    const [p, m] = t.split(".");
    const forged = Buffer.from(JSON.stringify({ u: "u_manager", exp: 9e15 })).toString("base64url");
    expect(verifyToken(`${forged}.${m}`, "k", 500)).toBeNull();
    expect(verifyToken(t, "other", 500)).toBeNull();
    expect(verifyToken(t, "k", 2000)).toBeNull();
    expect(verifyToken("garbage", "k", 0)).toBeNull();
    expect(verifyToken(undefined, "k", 0)).toBeNull();
    expect(p.length).toBeGreaterThan(5);
  });
});
describe("permissions", () => {
  it("lab techs cannot read medical or insurance", () => {
    expect(can("lab_tech", "patient.medical.read")).toBe(false);
    expect(can("lab_tech", "patient.insurance.read")).toBe(false);
    expect(() => assertCan("lab_tech", "billing.read")).toThrow(ForbiddenError);
  });
  it("only dentists approve AI and write the chart", () => {
    for (const r of ["front_desk", "lab_tech", "manager"] as const) { expect(can(r, "ai.approve")).toBe(false); expect(can(r, "chart.write")).toBe(false); }
    expect(can("dentist", "ai.approve")).toBe(true);
  });
  it("only managers read the audit log", () => {
    expect(can("manager", "audit.read")).toBe(true);
    expect(can("dentist", "audit.read")).toBe(false);
  });
});
