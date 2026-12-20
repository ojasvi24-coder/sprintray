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

import { earliestFreeSlot } from "./schedule";
import { homeChairs } from "./visits";

describe("earliestFreeSlot", () => {
  const h = (x: number) => x * 60;
  it("returns the first opening of the day when it fits, not the end of the last visit", () => {
    // Chair busy 9:00 to 17:00. Thirty and sixty minute visits fit at 8:00. Ninety does not fit before 9:00 or after 17:00.
    expect(earliestFreeSlot([{ start: h(9), end: h(17) }], 30, h(8), h(18))).toBe(h(8));
    expect(earliestFreeSlot([{ start: h(9), end: h(17) }], 60, h(8), h(18))).toBe(h(8));
    expect(earliestFreeSlot([{ start: h(9), end: h(17) }], 90, h(8), h(18))).toBeNull();
    expect(earliestFreeSlot([{ start: h(9), end: h(17) }], 60, h(8), h(18), h(8) + 20)).toBe(h(17));
  });
  it("finds 8:30 when only 8:00 to 8:30 is taken", () => {
    expect(earliestFreeSlot([{ start: h(8), end: h(8) + 30 }, { start: h(11), end: h(12) }], 60, h(8), h(18))).toBe(h(8) + 30);
  });
  it("skips gaps that are too short and merges the provider and chair", () => {
    const busy = [{ start: h(8), end: h(9) }, { start: h(9) + 30, end: h(11) }, { start: h(10), end: h(12) }];
    expect(earliestFreeSlot(busy, 60, h(8), h(18))).toBe(h(12));
    expect(earliestFreeSlot(busy, 30, h(8), h(18))).toBe(h(9));
  });
  it("respects a not-before time and returns null when nothing fits", () => {
    expect(earliestFreeSlot([], 60, h(8), h(18), h(14) + 5)).toBe(h(14) + 15);
    expect(earliestFreeSlot([{ start: h(8), end: h(17) + 30 }], 60, h(8), h(18))).toBeNull();
  });
});

describe("homeChairs", () => {
  it("uses the chair a provider is booked into most, else the matching position", () => {
    const appts = [{ providerId: "a", operatoryId: "o2" }, { providerId: "a", operatoryId: "o2" }, { providerId: "a", operatoryId: "o1" }];
    expect(homeChairs(appts, ["a", "b"], ["o1", "o2", "o3"])).toEqual({ a: "o2", b: "o2" });
    expect(homeChairs([], ["a", "b"], ["o1", "o2"])).toEqual({ a: "o1", b: "o2" });
  });
});

import { kindMismatch } from "./visits";
describe("kindMismatch", () => {
  it("blocks a cleaning linked to a crown item and allows the matching visit", () => {
    expect(kindMismatch("SR-401", "Hygiene visit")).toMatch(/does not match the linked crown item/);
    expect(kindMismatch("SR-401", "Exam and cleaning")).not.toBeNull();
    expect(kindMismatch("SR-401", "Crown prep")).toBeNull();
    expect(kindMismatch("SR-401", "Same-day crown")).toBeNull();
    expect(kindMismatch("SR-401", "Consultation")).toBeNull();
    expect(kindMismatch("SR-301", "Crown prep")).not.toBeNull();
    expect(kindMismatch("SR-999", "Hygiene visit")).toBeNull();
  });
});
