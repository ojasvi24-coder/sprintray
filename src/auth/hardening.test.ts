import { describe, expect, it } from "vitest";
import { refreshToken, signToken, verifyToken, MAX_SESSION_MS } from "./token";
import { can } from "./permissions";
import { navFor } from "@/domain/nav";

const MIN = 60_000;

describe("session timeout", () => {
  it("expires when idle and slides with activity", () => {
    const t = signToken("u_front", 30 * MIN, "k", 0);
    expect(verifyToken(t, "k", 31 * MIN)).toBeNull();
    const slid = refreshToken(t, "k", 20 * MIN, 30 * MIN)!;
    expect(verifyToken(slid, "k", 45 * MIN)).toBe("u_front");
    expect(refreshToken(t, "k", 31 * MIN, 30 * MIN)).toBeNull();
  });
  it("never outlives the absolute limit", () => {
    let t = signToken("u_front", 30 * MIN, "k", 0);
    for (let now = 25 * MIN; now < MAX_SESSION_MS; now += 25 * MIN) t = refreshToken(t, "k", now, 30 * MIN)!;
    expect(verifyToken(t, "k", MAX_SESSION_MS + 1)).toBeNull();
  });
});

describe("new permissions", () => {
  it("shows only the screens a role may open", () => {
    expect(navFor("lab_tech", "/lab").map((n) => n.id)).toEqual(["today", "patients", "schedule", "cases"]);
    expect(navFor("manager", "/manager").map((n) => n.id)).toContain("audit");
    expect(can("lab_tech", "eligibility.verify")).toBe(false);
  });
});
