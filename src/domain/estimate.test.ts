import { describe, expect, it } from "vitest";
import { estimatePlan, type Benefits } from "./estimate";

const asOf = new Date("2026-12-15T12:00:00Z");
const benefits: Benefits = { active: true, remaining: 80000, deductible: 5000, deductibleMet: 0, coverageBasic: 0.8, coverageMajor: 0.5, waitingMajorUntil: null };
const crown = (id: string, tooth: string, phase = 1) => ({ id, code: "SR-401", tooth, phase });

describe("plan estimate", () => {
  it("shares one annual maximum and one deductible across the plan, in phase order", () => {
    const r = estimatePlan([crown("b", "26", 2), crown("a", "16", 1)], benefits, [], asOf);
    expect(r.lines.get("a")!.insuranceCents).toBe(Math.round((118000 - 5000) * 0.5));
    expect(r.lines.get("b")!.insuranceCents).toBe(80000 - 56500);
    expect(r.lines.get("b")!.deductibleAppliedCents).toBe(0);
    expect(r.totalInsuranceCents).toBe(80000);
    expect(r.remainingAfterCents).toBe(0);
    expect(r.totalInsuranceCents + r.totalPatientCents).toBe(r.totalFeeCents);
  });
  it("pays nothing when a frequency limit, waiting period or inactive plan applies", () => {
    const history = [{ procedureCode: "SR-401", tooth: "16", performedAt: "2024-01-05" }];
    expect(estimatePlan([crown("a", "16")], benefits, history, asOf).totalInsuranceCents).toBe(0);
    expect(estimatePlan([crown("a", "26")], benefits, history, asOf).totalInsuranceCents).toBeGreaterThan(0);
    expect(estimatePlan([crown("a", "26")], { ...benefits, waitingMajorUntil: "2027-03-01" }, [], asOf).totalInsuranceCents).toBe(0);
    expect(estimatePlan([crown("a", "26")], { ...benefits, active: false }, [], asOf).totalInsuranceCents).toBe(0);
  });
  it("charges the full fee without insurance", () => {
    const r = estimatePlan([crown("a", "16")], null, [], asOf);
    expect(r.totalPatientCents).toBe(118000);
  });
});

describe("estimate explains a $0 insurance share", () => {
  it("names the annual maximum, used and remaining when the plan is spent", async () => {
    const { estimate } = await import("./procedures");
    const e = estimate("SR-201", { annualMax: 150000, usedYtd: 150000, coverageBasic: 0.8, coverageMajor: 0.5 });
    expect(e.insuranceCents).toBe(0);
    expect(e.explain.join(" ")).toMatch(/Annual maximum: \$1,500\. Used: \$1,500\. Remaining: \$0\..*insurance pays \$0/);
  });
});
