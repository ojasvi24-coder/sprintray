import { describe, expect, it } from "vitest";
import { CASE_STATES } from "./caseMachine";
import { pipelineStatus } from "./pipeline";

describe("pipeline status mapping (docs/adr/0001-case-status-mapping.md)", () => {
  it("maps every workflow stage as documented", () => {
    expect(CASE_STATES.map((s) => [s, pipelineStatus(s)])).toEqual([
      ["planned", null], ["scan_received", "SCANNED"], ["design_ready", "DESIGNED"], ["design_approved", "DESIGNED"], ["queued", "DESIGNED"],
      ["printing", "PRINTING"], ["washing", "PRINTING"], ["curing", "PRINTING"], ["qc", "READY"], ["delivered", "SEATED"], ["billed", "SEATED"],
    ]);
  });
  it("never produces MILLING", () => {
    expect(CASE_STATES.map(pipelineStatus)).not.toContain("MILLING");
  });
  it("only moves forward along the workflow", () => {
    const order = [null, "SCANNED", "DESIGNED", "PRINTING", "READY", "SEATED"];
    const ranks = CASE_STATES.map((s) => order.indexOf(pipelineStatus(s)));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });
});
