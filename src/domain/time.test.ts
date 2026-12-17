import { describe, expect, it } from "vitest";
import { addDays, businessIndex, isoWeekday, isWeekend, nearestBusinessDay, zonedParts, zonedToUtc } from "./time";

describe("practice time zone", () => {
  const tz = "America/Los_Angeles";
  it("converts wall time to UTC on both sides of daylight saving", () => {
    expect(zonedToUtc("2026-12-15", 10 * 60, tz).toISOString()).toBe("2026-12-15T18:00:00.000Z");
    expect(zonedToUtc("2026-07-15", 10 * 60, tz).toISOString()).toBe("2026-07-15T17:00:00.000Z");
    expect(zonedToUtc("2027-03-14", 10 * 60, tz).toISOString()).toBe("2027-03-14T17:00:00.000Z"); // the day clocks jump
  });
  it("reads an instant as a practice date and minute", () => {
    expect(zonedParts("2026-12-16T06:30:00Z", tz)).toEqual({ date: "2026-12-15", minutes: 22 * 60 + 30 });
  });
  it("adds calendar days across a month end", () => { expect(addDays("2026-12-31", 1)).toBe("2027-01-01"); });
});

describe("business days", () => {
  it("knows the weekday of a date", () => {
    expect(isoWeekday("2026-12-14")).toBe(1); // Monday
    expect(isoWeekday("2026-12-18")).toBe(5);
    expect(isoWeekday("2026-12-19")).toBe(6);
    expect(isoWeekday("2026-12-20")).toBe(7);
    expect([isWeekend("2026-12-18"), isWeekend("2026-12-19"), isWeekend("2026-12-20")]).toEqual([false, true, true]);
  });
  it("maps a weekend to the nearer weekday: Saturday back to Friday, Sunday forward to Monday", () => {
    expect(nearestBusinessDay("2026-12-18")).toBe("2026-12-18");
    expect(nearestBusinessDay("2026-12-19")).toBe("2026-12-18");
    expect(nearestBusinessDay("2026-12-20")).toBe("2026-12-21");
  });
  it("counts Monday to Friday days: a week is five, Friday to Monday is one", () => {
    expect(businessIndex("2026-12-21") - businessIndex("2026-12-14")).toBe(5);
    expect(businessIndex("2026-12-21") - businessIndex("2026-12-18")).toBe(1);
    expect(businessIndex("2026-12-19")).toBe(businessIndex("2026-12-18")); // a weekend date shares the Friday before
    expect(businessIndex("2000-12-29") - businessIndex("2001-01-01")).toBe(-1); // before the 2001 origin
  });
});
