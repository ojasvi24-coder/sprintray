import { createHash } from "node:crypto";

export interface ClaimSubmission { claimId: string; carrier: string; lines: { procedureCode: string; tooth: string | null; feeCents: number }[]; narrative: string | null; attachments: string[] }
export interface SubmissionResult { accepted: boolean; reference: string; reason: string | null }
export interface ClaimsClearinghouse {
  readonly mode: "demo" | "live";
  submit(claim: ClaimSubmission): Promise<SubmissionResult>;
}

/** Demo mode. Nothing leaves the machine; no 837D is transmitted to anyone. */
export const mockClearinghouse: ClaimsClearinghouse = {
  mode: "demo",
  async submit(claim) {
    const reference = `DEMO-${createHash("sha256").update(claim.claimId).digest("hex").slice(0, 8).toUpperCase()}`;
    return claim.lines.length ? { accepted: true, reference, reason: null } : { accepted: false, reference, reason: "Claim has no lines" };
  },
};

export const clearinghouse: ClaimsClearinghouse = mockClearinghouse;
