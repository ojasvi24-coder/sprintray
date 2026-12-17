import { describe, expect, it } from "vitest";
import { ALL_TEETH, conditionTone, toothName } from "./teeth";
describe("teeth", () => {
  it("has 32 unique FDI teeth", () => { expect(new Set(ALL_TEETH).size).toBe(32); });
  it("names teeth", () => { expect(toothName("36")).toBe("lower left first molar"); });
  it("tones conditions", () => { expect(conditionTone("Caries")).toBe("error"); expect(conditionTone("Fractured cusp, existing large restoration")).toBe("error"); expect(conditionTone("Filling")).toBe("ok"); });
});
