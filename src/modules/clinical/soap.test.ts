import { describe, expect, it } from "vitest";
import { draftSoap, incompleteBody, incompleteSections, noteBody } from "./soap";

const t = "Patient reports sensitivity to cold on the upper left. Exam shows a fractured cusp on tooth 14. Bitewing radiograph taken. Assessment: clinician to confirm fracture extent. Plan to recommend a crown and schedule next week. Weather was nice.";

describe("SOAP drafting", () => {
  const d = draftSoap(t);
  it("sorts the clinician's own sentences into sections", () => {
    expect(d.subjective).toContain("sensitivity to cold");
    expect(d.objective).toContain("tooth 14");
    expect(d.plan).toContain("recommend a crown");
    expect(d.unsorted).toContain("Weather");
  });
  it("repeats an assessment only when the clinician stated one, and never writes one itself", () => {
    expect(d.assessment).toContain("clinician to confirm fracture extent");
    expect(draftSoap("Patient reports pain. Plan to return.").assessment).toBe("");
  });
  it("suggests catalog procedures by keyword and says why", () => {
    expect(d.suggestedProcedures.map((x) => x.code)).toContain("SR-401");
    expect(d.suggestedProcedures[0].why).toMatch(/appears in the transcript/);
  });
  it("is deterministic", () => { expect(draftSoap(t)).toEqual(draftSoap(t)); });
  it("marks empty sections instead of inventing text", () => {
    expect(noteBody({ subjective: "x", objective: "", assessment: "", plan: " " })).toBe("S: x\nO: [not recorded]\nA: [not recorded]\nP: [not recorded]");
  });
  it("handles empty and huge input", () => {
    expect(draftSoap("").subjective).toBe("");
    expect(() => draftSoap("word. ".repeat(50_000))).not.toThrow();
  });
  it("routes exam findings like percussion and palpation to Objective, not Unsorted", () => {
    const x = draftSoap("Percussion negative. Palpation tender, no swelling. Cold test lingering on 19. EPT within normal limits.");
    expect(x.objective).toMatch(/Percussion negative/);
    expect(x.objective).toMatch(/Cold test/);
    expect(x.objective).toMatch(/EPT/);
    expect(x.unsorted).toBe("");
  });
  it("lists sections that are empty or still say Clinician to complete", () => {
    expect(incompleteSections({ subjective: "x", objective: "y", assessment: "", plan: "z" })).toEqual(["Assessment"]);
    expect(incompleteSections({ subjective: "x", objective: "Clinician to complete", assessment: "a", plan: "z" })).toEqual(["Objective"]);
    expect(incompleteSections({ subjective: "x", objective: "y", assessment: "a", plan: "z" })).toEqual([]);
  });
  it("applies the same check to stored notes", () => {
    expect(incompleteBody(noteBody({ subjective: "x", objective: "", assessment: "a", plan: "p" }))).toEqual(["Objective"]);
    expect(incompleteBody("Fictional demo note. Fine.")).toEqual([]);
  });
  it("puts consent and agreement statements in Plan so nothing is left unsorted", () => {
    const x = draftSoap("Patient agrees to proceed. Patient consents to the crown. Patient wishes to schedule next week.");
    expect(x.plan).toMatch(/agrees to proceed/);
    expect(x.plan).toMatch(/consents/);
    expect(x.unsorted).toBe("");
  });
});
