import { describe, expect, it } from "vitest";
import { patientListEmpty } from "./emptyList";

describe("empty patient list message", () => {
  it("never quotes an empty filter", () => {
    expect(patientListEmpty("", 0).text).not.toContain("“");
    expect(patientListEmpty("   ", 5).text).not.toMatch(/matches/);
  });
  it("names the filter when there is one and offers to clear it", () => {
    expect(patientListEmpty("Zed", 5)).toEqual({ text: "No patient matches “Zed”.", clearable: true });
  });
  it("invites adding the first patient in an empty practice", () => { expect(patientListEmpty("", 0).text).toMatch(/Add the first patient/); });
});
