import { describe, expect, it } from "vitest";
import { holidayName } from "./holidays";

describe("holidayName", () => {
  it("names fixed and floating holidays", () => {
    expect(holidayName("2026-12-25")).toBe("Christmas Day");
    expect(holidayName("2027-01-18")).toBe("Martin Luther King Jr. Day");
    expect(holidayName("2026-11-26")).toBe("Thanksgiving");
    expect(holidayName("2026-05-25")).toBe("Memorial Day");
  });
  it("moves a weekend holiday to the nearest weekday", () => {
    expect(holidayName("2026-07-03")).toBe("Independence Day"); // July 4 is a Saturday
    expect(holidayName("2027-12-24")).toBe("Christmas Day"); // Dec 25 is a Saturday
    expect(holidayName("2027-12-31")).toBe("New Year's Day"); // Jan 1 2028 is a Saturday
  });
  it("is null on ordinary days", () => {
    expect(holidayName("2026-12-21")).toBeNull();
  });
});
