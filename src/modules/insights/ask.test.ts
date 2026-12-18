import { describe, expect, it } from "vitest";
import { matchMetric, SUPPORTED_QUESTIONS } from "./ask";
import { noShowRisk } from "./risk";

describe("ask your data", () => {
  it("routes questions to predefined metrics", () => {
    expect(matchMetric("What is our no-show rate?")?.id).toBe("noshow");
    expect(matchMetric("how much did we collect last month")?.id).toBe("collections");
    expect(matchMetric("Which patients owe us money")?.id).toBe("unpaid");
    expect(matchMetric("how busy are the printers")?.id).toBe("printers");
  });
  it("declines anything it has no metric for, including injected SQL", () => {
    expect(matchMetric("write me a poem")).toBeNull();
    expect(matchMetric("'; DROP TABLE Patient; --")).toBeNull();
    expect(SUPPORTED_QUESTIONS.length).toBeGreaterThanOrEqual(6);
  });
});

describe("no-show risk", () => {
  const base = { priorVisits: 4, priorMissed: 0, priorCancelled: 0, daysBooked: 7, hour: 10, unconfirmed: false, kind: "Crown" };
  it("is low for a reliable patient and explains nothing extra", () => { const r = noShowRisk(base); expect(r.level).toBe("low"); expect(r.reasons).toEqual([]); });
  it("rises with missed visits and says why", () => {
    const r = noShowRisk({ ...base, priorMissed: 2, unconfirmed: true });
    expect(r.level).toBe("high"); expect(r.reasons.join(" ")).toMatch(/missed/); expect(r.score).toBeLessThanOrEqual(0.95);
  });
});
