import { describe, expect, it } from "vitest";
import { blocking, payerOf, scanClaim, type ScanInput } from "./claimRules";
import { recordGaps } from "./recordGaps";

const base: ScanInput = { lines: [{ procedureCode: "SR-401", tooth: "46", surfaces: null }], narrative: null, attachments: [], dateOfService: "2026-12-10", history: [], asOf: new Date("2026-12-15") };
const ids = (i: Partial<ScanInput>) => scanClaim({ ...base, ...i }).map((x) => x.ruleId).sort();
const narrative = "Fractured distal cusp with recurrent decay; insufficient structure for a filling.";

describe("claim shield", () => {
  it("asks for a narrative and X-ray, and is clean once both are there", () => {
    expect(ids({})).toEqual(["narrative", "xray"]);
    expect(ids({ narrative, attachments: ["xray"] })).toEqual([]);
  });
  it("blocks a frequency conflict until a narrative justifies it", () => {
    const history = [{ procedureCode: "SR-401", tooth: "46", performedAt: "2023-12-01" }];
    expect(blocking(scanClaim({ ...base, history, attachments: ["xray"] })).map((i) => i.ruleId)).toContain("frequency");
    const after = scanClaim({ ...base, history, attachments: ["xray"], narrative });
    expect(after.map((i) => [i.ruleId, i.severity])).toEqual([["frequency", "warn"]]);
  });
  it("checks perio charts, surfaces, tooth type, bundling and filing age", () => {
    expect(ids({ lines: [{ procedureCode: "SR-202", tooth: null, surfaces: null }] })).toEqual(["perio"]);
    expect(ids({ lines: [{ procedureCode: "SR-301", tooth: "11", surfaces: "" }] })).toEqual(["posterior", "surfaces"]);
    expect(ids({ narrative, attachments: ["xray"], lines: [{ procedureCode: "SR-401", tooth: "46", surfaces: null }, { procedureCode: "SR-301", tooth: "46", surfaces: "O" }] })).toEqual(["bundle-buildup"]);
    expect(ids({ narrative, attachments: ["xray"], dateOfService: "2025-10-01" })).toEqual(["timely"]);
    expect(ids({ narrative, attachments: ["xray"], lines: [{ procedureCode: "SR-401", tooth: null, surfaces: null }] })).toEqual(["tooth-required"]);
  });
});

describe("payer-dependent checks", () => {
  it("does not ask a self-pay patient's claim for a narrative, an X-ray or insurance limits", () => {
    expect(ids({ payer: "self_pay" })).toEqual([]);
    expect(ids({ payer: "insurance" })).toEqual(["narrative", "xray"]);
  });
  it("still checks the tooth and surfaces for a self-pay claim", () => {
    expect(ids({ payer: "self_pay", lines: [{ procedureCode: "SR-401", tooth: null, surfaces: null }] })).toEqual(["tooth-required"]);
  });
  it("reads the payer from the carrier name", () => {
    expect(payerOf("Self pay")).toBe("self_pay");
    expect(payerOf(null)).toBe("self_pay");
    expect(payerOf("Delta Demo Dental")).toBe("insurance");
  });
});

describe("early record warnings", () => {
  const asOf = new Date("2026-12-15");
  const gaps = (carrier: string | null, history: { procedureCode: string; tooth: string | null; performedAt: string }[] = [], hasImage = false) =>
    recordGaps({ procedureCodes: ["SR-401"], carrier, history, hasImage, asOf }).map((g) => g.kind).sort();
  it("warns about a missing exam and X-ray for an insured crown", () => { expect(gaps("Delta Demo Dental")).toEqual(["exam", "xray"]); });
  it("does not ask a self-pay patient for an X-ray", () => { expect(gaps(null)).toEqual(["exam"]); });
  it("is quiet when an exam and an X-ray are on file", () => {
    expect(gaps("Delta Demo Dental", [{ procedureCode: "SR-102", tooth: null, performedAt: "2026-06-01" }, { procedureCode: "SR-103", tooth: "46", performedAt: "2026-06-01" }])).toEqual([]);
    expect(gaps("Delta Demo Dental", [{ procedureCode: "SR-101", tooth: null, performedAt: "2026-06-01" }], true)).toEqual([]);
  });
  it("ignores an exam older than a year", () => { expect(gaps(null, [{ procedureCode: "SR-101", tooth: null, performedAt: "2025-06-01" }])).toEqual(["exam"]); });
});

describe("tooth numbering in messages", () => {
  const msg = (numbering: "fdi" | "universal") => scanClaim({ ...base, numbering }).find((x) => x.ruleId === "xray")!.message;
  it("names the tooth in the chosen system", () => {
    expect(msg("fdi")).toContain("on 46");
    expect(msg("universal")).toContain("on 30");
  });
});

import { friendlyDate, friendlyInstant } from "./time";
import { claimStatus } from "./claimStatus";
describe("friendly dates and one claim status model", () => {
  it("formats dates without ISO", () => {
    expect(friendlyDate("2026-09-17")).toBe("Sep 17, 2026");
    expect(friendlyDate("2026-12-01T10:00:00.000Z")).toBe("Dec 1, 2026");
    expect(friendlyInstant("2026-12-19T05:14:00Z", "America/Los_Angeles")).toBe("Dec 18, 2026");
  });
  it("uses the same words for a draft everywhere", () => {
    expect(claimStatus("draft", 0).label).toBe("Draft, ready to send");
    expect(claimStatus("draft", 2).label).toBe("Draft, 2 to fix");
  });
});
