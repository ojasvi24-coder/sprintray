import { describe, expect, it } from "vitest";
import { blocking, scanClaim, type ScanInput } from "./claimRules";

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
