import { describe, expect, it } from "vitest";
import { ageBalance } from "./aging";
import { draftNarrative } from "./narrative";

const asOf = new Date("2026-12-20T12:00:00Z");
const ago = (d: number) => new Date(asOf.getTime() - d * 864e5);

describe("aging", () => {
  it("settles the oldest charge first and buckets what is left by age", () => {
    const a = ageBalance([{ amountCents: 10000, at: ago(100) }, { amountCents: 5000, at: ago(40) }, { amountCents: -12000, at: ago(5) }], asOf);
    expect(a).toMatchObject({ "90+": 0, "61-90": 0, "31-60": 3000, "0-30": 0, total: 3000 });
  });
  it("keeps a fully unpaid old charge in 90+ and ignores a paid-up account", () => {
    expect(ageBalance([{ amountCents: 7000, at: ago(120) }], asOf)["90+"]).toBe(7000);
    expect(ageBalance([{ amountCents: 7000, at: ago(120) }, { amountCents: -7000, at: ago(1) }], asOf).total).toBe(0);
  });
});

describe("claim narrative draft", () => {
  const lines = [{ label: "Crown", tooth: "46" }];
  it("uses only recorded findings and the clinician's own note", () => {
    const { text, missing } = draftNarrative(lines, [{ tooth: "46", condition: "Fractured cusp", surfaces: "MO", note: "Large existing restoration, little sound structure." }]);
    expect(text).toContain("fractured cusp on surfaces MO");
    expect(text).toContain("Large existing restoration, little sound structure.");
    expect(missing).toEqual([]);
  });
  it("never invents facts: with no finding it says so, and with no note it asks for one", () => {
    expect(draftNarrative(lines, []).text).toBe("");
    expect(draftNarrative(lines, []).missing[0]).toMatch(/No finding is recorded/);
    const r = draftNarrative(lines, [{ tooth: "46", condition: "Caries" }]);
    expect(r.text).not.toMatch(/extensive|severe|little tooth|remaining/i);
    expect(r.missing[0]).toMatch(/clinician's note on the remaining tooth structure/);
  });
  it("never drops dictated text: the draft is appended, and not repeated", () => {
    const f = [{ tooth: "46", condition: "Caries" }];
    const once = draftNarrative(lines, f, "Patient reports cold sensitivity.").text;
    expect(once.startsWith("Patient reports cold sensitivity.")).toBe(true);
    expect(draftNarrative(lines, f, once).text).toBe(once);
  });
});
