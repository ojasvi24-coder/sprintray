import { describe, expect, it } from "vitest";
import { forProvider, Pseudonymizer, scrubText, stripDenied } from "./redact";

describe("redaction", () => {
  it("scrubs emails, phones, ids, birth dates, addresses and insurance ids from text", () => {
    const s = scrubText("Call 555-010-0100 or (555) 010-0199, mail ana@example.com, SSN 123-45-6789, born 1980-02-03, lives at 12 Oak Street, member id: ABC123456.");
    for (const bad of ["555-010-0100", "010-0199", "ana@example.com", "123-45-6789", "1980-02-03", "12 Oak Street", "ABC123456"]) expect(s).not.toContain(bad);
    expect(s).toContain("[phone]"); expect(s).toContain("[email]");
  });
  it("leaves ordinary practice text alone", () => {
    expect(scrubText("Crown on tooth 14 is due Friday at 8:00 AM.")).toBe("Crown on tooth 14 is due Friday at 8:00 AM.");
  });
  it("removes denied keys at any depth", () => {
    expect(stripDenied({ name: "x", birthDate: "1990-01-01", nested: [{ phone: "1", ok: 2 }] })).toEqual({ name: "x", nested: [{ ok: 2 }] });
  });
  it("swaps names for tokens and restores them", () => {
    const p = new Pseudonymizer(); p.register("Sam Okafor"); p.register("Sam Okafor Jr");
    const sent = forProvider({ items: [{ title: "Sam Okafor Jr owes $10", birthDate: "2000-01-01" }] }, p);
    expect(JSON.stringify(sent)).not.toContain("Okafor"); expect(JSON.stringify(sent)).not.toContain("2000");
    expect(p.restore("Patient B owes $10")).toBe("Sam Okafor Jr owes $10");
  });
});
