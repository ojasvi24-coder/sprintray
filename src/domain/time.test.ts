import { describe, expect, it } from "vitest";
import { addDays, zonedParts, zonedToUtc } from "./time";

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
