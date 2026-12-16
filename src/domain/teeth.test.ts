import { describe, expect, it } from "vitest";
import { ALL_TEETH, conditionTone, toDatasetNotation, toothName } from "./teeth";
describe("teeth", () => {
  it("has 32 unique FDI teeth", () => { expect(new Set(ALL_TEETH).size).toBe(32); });
  it("converts FDI 36 to lower left 6", () => { expect(toDatasetNotation("36")).toEqual({ quadrant: "LL", tooth: 6 }); });
  it("names teeth", () => { expect(toothName("36")).toBe("lower left first molar"); });
  it("tones conditions", () => { expect(conditionTone("Caries")).toBe("error"); expect(conditionTone("Fractured cusp, existing large restoration")).toBe("error"); expect(conditionTone("Filling")).toBe("ok"); });
});
