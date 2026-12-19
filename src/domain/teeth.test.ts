import { describe, expect, it } from "vitest";
import { ALL_TEETH, conditionTone, toothName } from "./teeth";
describe("teeth", () => {
  it("has 32 unique FDI teeth", () => { expect(new Set(ALL_TEETH).size).toBe(32); });
  it("names teeth", () => { expect(toothName("36")).toBe("lower left first molar"); });
  it("tones conditions", () => { expect(conditionTone("Caries")).toBe("error"); expect(conditionTone("Fractured cusp, existing large restoration")).toBe("error"); expect(conditionTone("Filling")).toBe("ok"); });
});

import { fromUniversal, normalizeSurfaces, showTooth, toUniversal } from "./teeth";
describe("numbering and surfaces", () => {
  it("maps FDI to Universal both ways for all 32 teeth", () => {
    expect(toUniversal("18")).toBe("1"); expect(toUniversal("11")).toBe("8"); expect(toUniversal("21")).toBe("9");
    expect(toUniversal("28")).toBe("16"); expect(toUniversal("38")).toBe("17"); expect(toUniversal("48")).toBe("32");
    for (const t of ALL_TEETH) expect(fromUniversal(toUniversal(t))).toBe(t);
    expect(new Set(ALL_TEETH.map(toUniversal)).size).toBe(32);
  });
  it("shows the chosen numbering", () => { expect(showTooth("46", "universal")).toBe("30"); expect(showTooth("46", "fdi")).toBe("46"); });
  it("keeps surfaces in M O D B L order without repeats", () => { expect(normalizeSurfaces("lbmo")).toBe("MOBL"); expect(normalizeSurfaces("")).toBeNull(); });
});
