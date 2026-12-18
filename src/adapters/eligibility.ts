import { createHash } from "node:crypto";
import { DEDUCTIBLE_CENTS } from "@/domain/procedures";

export interface EligibilityRequest { carrier: string; memberId: string; annualMaxCents: number; usedYtdCents: number; dateOfService: string }
export interface EligibilityResult {
  active: boolean;
  annualMaxCents: number;
  remainingCents: number;
  deductibleCents: number;
  deductibleMetCents: number;
  waitingMajorUntil: string | null;
  /** Set when the check itself failed, as opposed to the plan having a problem. */
  error: string | null;
}
export interface EligibilityProvider {
  readonly mode: "demo" | "live";
  check(req: EligibilityRequest): Promise<EligibilityResult>;
}

/** Demo mode. No payer is contacted: answers are derived from the seeded policy and a hash of the member id. */
export const mockEligibility: EligibilityProvider = {
  mode: "demo",
  async check(req) {
    const h = createHash("sha256").update(req.memberId).digest();
    const base = { annualMaxCents: req.annualMaxCents, deductibleCents: DEDUCTIBLE_CENTS, deductibleMetCents: h[0] % 2 ? DEDUCTIBLE_CENTS : 0, waitingMajorUntil: null as string | null };
    if (req.carrier === "No insurance" || req.annualMaxCents <= 0) {
      return { ...base, active: false, remainingCents: 0, error: "No active dental plan found" };
    }
    if (h[1] % 11 === 0) {
      const d = new Date(req.dateOfService);
      d.setMonth(d.getMonth() + 3);
      base.waitingMajorUntil = d.toISOString().slice(0, 10);
    }
    return { ...base, active: true, remainingCents: Math.max(0, req.annualMaxCents - req.usedYtdCents), error: null };
  },
};

export const eligibilityProvider: EligibilityProvider = mockEligibility;
