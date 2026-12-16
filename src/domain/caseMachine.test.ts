import { describe, expect, it } from "vitest";
import { CASE_STATES, IllegalTransitionError, legalEvents, transition, type CaseEvent, type CaseSnapshot } from "./caseMachine";

const happy: CaseEvent[] = [
  { type: "SCAN_RECEIVED" }, { type: "DESIGN_READY" }, { type: "DESIGN_APPROVED" }, { type: "QUEUED" },
  { type: "PRINT_STARTED" }, { type: "PRINT_DONE" }, { type: "WASH_DONE" }, { type: "CURE_DONE" },
  { type: "DELIVERED" }, { type: "BILLED" },
];

describe("case state machine", () => {
  it("walks the full hero flow to billed", () => {
    let c: CaseSnapshot = { state: "planned", reprintCount: 0 };
    const seen = [c.state];
    for (const e of happy) { c = transition(c, e); seen.push(c.state); }
    expect(seen).toEqual([...CASE_STATES]);
    expect(c.reprintCount).toBe(0);
  });
  it("rejects illegal transitions", () => {
    expect(() => transition({ state: "planned", reprintCount: 0 }, { type: "PRINT_DONE" })).toThrow(IllegalTransitionError);
    expect(() => transition({ state: "billed", reprintCount: 0 }, { type: "BILLED" })).toThrow(IllegalTransitionError);
  });
  it("failed print requeues and counts a reprint with reason", () => {
    const c = transition({ state: "printing", reprintCount: 0 }, { type: "PRINT_FAILED", reason: "tank low" });
    expect(c).toEqual({ state: "queued", reprintCount: 1, lastFailure: "tank low" });
  });
  it("QC failure requeues", () => {
    expect(transition({ state: "qc", reprintCount: 1 }, { type: "QC_FAILED", reason: "margin gap" }).state).toBe("queued");
  });
  it("design rejection returns to scan_received", () => {
    expect(transition({ state: "design_ready", reprintCount: 0 }, { type: "DESIGN_REJECTED" }).state).toBe("scan_received");
  });
  it("exposes legal events per state", () => {
    expect(legalEvents("printing").sort()).toEqual(["PRINT_DONE", "PRINT_FAILED"]);
    expect(legalEvents("billed")).toEqual([]);
  });
});
