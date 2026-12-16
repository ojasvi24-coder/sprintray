import { describe, expect, it } from "vitest";
import { findConflict, snapMinutes, type Slot } from "./schedule";

const s = (id: string, op: string, pr: string, a: string, b: string, status = "scheduled"): Slot => ({ id, operatoryId: op, providerId: pr, startsAt: `2026-12-16T${a}:00Z`, endsAt: `2026-12-16T${b}:00Z`, status });
const day = [s("a", "op_1", "pr_1", "09:00", "10:00"), s("b", "op_2", "pr_2", "09:00", "10:00"), s("x", "op_1", "pr_1", "11:00", "12:00", "cancelled")];

describe("findConflict", () => {
  it("flags the same operatory", () => { expect(findConflict(day, s("n", "op_1", "pr_9", "09:30", "10:30"))).toEqual({ with: "a", reason: "operatory" }); });
  it("flags the same provider in another operatory", () => { expect(findConflict(day, s("n", "op_3", "pr_2", "09:30", "10:30"))).toEqual({ with: "b", reason: "provider" }); });
  it("allows back-to-back appointments", () => { expect(findConflict(day, s("n", "op_1", "pr_1", "10:00", "11:00"))).toBeNull(); });
  it("ignores cancelled appointments", () => { expect(findConflict(day, s("n", "op_1", "pr_1", "11:15", "11:45"))).toBeNull(); });
  it("ignores the appointment being moved", () => { expect(findConflict(day, s("a", "op_1", "pr_1", "09:15", "10:15"))).toBeNull(); });
});
describe("snap", () => { it("snaps to 15 minutes", () => { expect(snapMinutes(37)).toBe(30); expect(snapMinutes(38)).toBe(45); }); });
