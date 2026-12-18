import { z } from "zod";

/** Prompts are versioned in code. Bump the version whenever the text or the output shape changes. */
export const APPEAL_PROMPT = {
  version: "appeal-v1",
  system: "Draft a short, factual dental claim appeal letter from the fields given. Do not invent clinical findings.",
};

export const appealInput = z.object({
  carrier: z.string(), claimId: z.string(), dateOfService: z.string(), denialReason: z.string(),
  lines: z.array(z.object({ procedureCode: z.string(), label: z.string(), tooth: z.string().nullable() })),
  narrative: z.string().nullable(), attachments: z.array(z.string()),
});
export type AppealInput = z.infer<typeof appealInput>;
export const appealOutput = z.object({ letter: z.string().min(50), missing: z.array(z.string()) });
export type AppealOutput = z.infer<typeof appealOutput>;

export interface LLMProvider {
  readonly mode: "mock" | "live";
  draftAppeal(input: AppealInput): Promise<unknown>; // validated by the caller against appealOutput
}

/** Demo mode: a template, not a model. */
export const mockLlm: LLMProvider = {
  mode: "mock",
  async draftAppeal(i) {
    const items = i.lines.map((l) => `${l.procedureCode} (${l.label})${l.tooth ? ` on tooth ${l.tooth}` : ""}`).join(", ");
    const missing = [...(i.attachments.includes("xray") ? [] : ["pre-op X-ray"]), ...(i.narrative ? [] : ["clinical narrative"])];
    return {
      missing,
      letter: [
        `To: ${i.carrier}, Claims Review`,
        `Re: Claim ${i.claimId}, date of service ${i.dateOfService}`,
        ``,
        `We request reconsideration of the denial of ${items}. The stated reason was: "${i.denialReason}".`,
        i.narrative ? `Clinical narrative: ${i.narrative}` : `[Add the clinical narrative before sending.]`,
        i.attachments.length ? `Enclosed: ${i.attachments.map((a) => a.replace("_", " ")).join(", ")}.` : `[Attach the supporting records before sending.]`,
        ``,
        `Please reprocess the claim. Contact our office with any questions.`,
      ].join("\n"),
    };
  },
};

export const llmProvider: LLMProvider = mockLlm;
