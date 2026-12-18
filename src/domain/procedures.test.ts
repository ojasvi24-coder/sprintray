import { describe, expect, it } from "vitest";
import { PROCEDURES, codeForIndication, estimate, getProcedure, internalCodeSet, isProcedureCode } from "./procedures";

const policy = { annualMax: 150000, usedYtd: 0, coverageBasic: 0.8, coverageMajor: 0.5 };

describe("procedure catalog", () => {
  it("has unique, well-formed code numbers", () => {
    const nums = PROCEDURES.map((x) => x.code);
    expect(new Set(nums).size).toBe(nums.length);
    for (const n of nums) expect(n).toMatch(/^SR-\d{3}$/);
  });
  it("contains no long descriptor text (ADA copyright guard)", () => {
    for (const x of PROCEDURES) expect(x.label.length).toBeLessThanOrEqual(45);
  });
  it("looks up codes and rejects unknown ones", () => {
    expect(getProcedure("SR-401").label).toBe("Crown, ceramic");
    expect(isProcedureCode("D9999")).toBe(false);
    expect(() => getProcedure("D9999")).toThrow();
  });
  it("maps every case indication that the pipeline produces to a code", () => {
    for (const i of ["crown", "night_guard", "surgical_guide", "retainer", "denture"] as const) {
      expect(codeForIndication(i).indication).toBe(i);
    }
    expect(codeForIndication("crown").code).toBe("SR-401");
  });
});

describe("code set adapter", () => {
  it("exposes the internal catalog and maps no external codes", () => {
    expect(internalCodeSet.list()).toBe(PROCEDURES);
    expect(PROCEDURES.every((x) => internalCodeSet.externalCode(x.code) === null)).toBe(true);
  });
});

describe("insurance estimate", () => {
  it("pays the major percentage of the fee", () => {
    const e = estimate("SR-401", policy);
    expect(e.insuranceCents).toBe(59000);
    expect(e.patientCents).toBe(59000);
    expect(e.cappedByAnnualMax).toBe(false);
  });
  it("covers preventive in full, with no deductible", () => {
    const e = estimate("SR-201", policy, { deductibleRemainingCents: 5000 });
    expect(e.insuranceCents).toBe(12500);
    expect(e.deductibleAppliedCents).toBe(0);
  });
  it("applies the deductible before the percentage", () => {
    const e = estimate("SR-301", policy, { deductibleRemainingCents: 5000 });
    expect(e.deductibleAppliedCents).toBe(5000);
    expect(e.insuranceCents).toBe(Math.round((21000 - 5000) * 0.8));
    expect(e.patientCents + e.insuranceCents).toBe(e.feeCents);
  });
  it("caps at the remaining annual maximum and says so", () => {
    const e = estimate("SR-401", { ...policy, usedYtd: 130000 });
    expect(e.insuranceCents).toBe(20000);
    expect(e.cappedByAnnualMax).toBe(true);
    expect(e.explain.join(" ")).toMatch(/Annual maximum/);
  });
  it("pays nothing when the maximum is exhausted", () => {
    const e = estimate("SR-401", { ...policy, usedYtd: 150000 });
    expect(e.insuranceCents).toBe(0);
    expect(e.patientCents).toBe(118000);
  });
  it("charges the full fee with no policy", () => {
    const e = estimate("SR-401", null);
    expect(e.insuranceCents).toBe(0);
    expect(e.patientCents).toBe(118000);
  });
  it("never produces negative or fractional cents", () => {
    for (const x of PROCEDURES) {
      const e = estimate(x.code, { annualMax: 99999, usedYtd: 33333, coverageBasic: 0.7, coverageMajor: 0.45 }, { deductibleRemainingCents: 5000 });
      expect(Number.isInteger(e.insuranceCents)).toBe(true);
      expect(e.insuranceCents).toBeGreaterThanOrEqual(0);
      expect(e.patientCents).toBeGreaterThanOrEqual(0);
      expect(e.insuranceCents + e.patientCents).toBe(e.feeCents);
    }
  });
});
