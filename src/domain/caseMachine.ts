// Case state machine: pure, no I/O. Every transition is validated.
export const CASE_STATES = [
  "planned", "scan_received", "design_ready", "design_approved", "queued",
  "printing", "washing", "curing", "qc", "delivered", "billed",
] as const;
export type CaseState = (typeof CASE_STATES)[number];

export type CaseEvent =
  | { type: "SCAN_RECEIVED" }
  | { type: "DESIGN_READY" }
  | { type: "DESIGN_APPROVED" }
  | { type: "DESIGN_REJECTED" }
  | { type: "QUEUED" }
  | { type: "PRINT_STARTED" }
  | { type: "PRINT_FAILED"; reason: string }
  | { type: "PRINT_DONE" }
  | { type: "WASH_DONE" }
  | { type: "CURE_DONE" }
  | { type: "QC_FAILED"; reason: string }
  | { type: "DELIVERED" }
  | { type: "BILLED" };

export interface CaseSnapshot {
  state: CaseState;
  reprintCount: number;
  lastFailure?: string;
}

const NEXT: Record<CaseState, Partial<Record<CaseEvent["type"], CaseState>>> = {
  planned: { SCAN_RECEIVED: "scan_received" },
  scan_received: { DESIGN_READY: "design_ready" },
  design_ready: { DESIGN_APPROVED: "design_approved", DESIGN_REJECTED: "scan_received" },
  design_approved: { QUEUED: "queued" },
  queued: { PRINT_STARTED: "printing" },
  printing: { PRINT_DONE: "washing", PRINT_FAILED: "queued" },
  washing: { WASH_DONE: "curing" },
  curing: { CURE_DONE: "qc" },
  qc: { DELIVERED: "delivered", QC_FAILED: "queued" },
  delivered: { BILLED: "billed" },
  billed: {},
};

export class IllegalTransitionError extends Error {
  constructor(public from: CaseState, public event: string) {
    super(`Illegal transition: ${event} from ${from}`);
  }
}

export function transition(c: CaseSnapshot, e: CaseEvent): CaseSnapshot {
  const to = NEXT[c.state][e.type];
  if (!to) throw new IllegalTransitionError(c.state, e.type);
  const failed = e.type === "PRINT_FAILED" || e.type === "QC_FAILED";
  return {
    state: to,
    reprintCount: failed ? c.reprintCount + 1 : c.reprintCount,
    lastFailure: failed ? e.reason : c.lastFailure,
  };
}

export function legalEvents(state: CaseState): CaseEvent["type"][] {
  return Object.keys(NEXT[state]) as CaseEvent["type"][];
}

const LABELS: Partial<Record<CaseState, string>> = { qc: "Quality check" };
export const stageLabel = (s: string) => LABELS[s as CaseState] ?? s.replace("_", " ").replace(/^./, (c) => c.toUpperCase());
