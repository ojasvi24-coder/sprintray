import { describe, expect, it } from "vitest";
import { detectAllergies, missingAllergies } from "./allergy";

describe("detectAllergies", () => {
  it("finds an allergy stated in a note", () => {
    expect(detectAllergies("Pt reports allergic to penicillin (rash). Proceed with exam.")).toEqual(["Penicillin"]);
    expect(detectAllergies("Latex allergy noted at intake.")).toEqual(["Latex"]);
    expect(detectAllergies("Hx anaphylaxis to codeine; avoid opioids.")).toEqual(["Codeine"]);
  });
  it("ignores negations and unrelated mentions", () => {
    expect(detectAllergies("Denies any allergies. Penicillin was not prescribed.")).toEqual([]);
    expect(detectAllergies("No known allergies.")).toEqual([]);
  });
  it("lists each substance once", () => {
    expect(detectAllergies("Allergic to penicillin. Penicillin allergy confirmed with mother.")).toEqual(["Penicillin"]);
  });
  it("suggests only what is not already on the list", () => {
    expect(missingAllergies(["Allergic to penicillin and latex."], ["penicillin"])).toEqual(["Latex"]);
    expect(missingAllergies(["Allergic to penicillin."], [])).toEqual(["Penicillin"]);
  });
});
