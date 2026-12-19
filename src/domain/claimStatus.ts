// One status model for claims, used by the dashboard, the claims list and the claim page.
export type ClaimTone = "ok" | "warn" | "error" | "info" | "muted";

export function claimStatus(status: string, blockers = 0): { label: string; tone: ClaimTone } {
  switch (status) {
    case "draft": return blockers > 0 ? { label: `Draft, ${blockers} to fix`, tone: "warn" } : { label: "Draft, ready to send", tone: "info" };
    case "rejected": return { label: blockers > 0 ? `Denied, ${blockers} to fix` : "Denied", tone: "error" };
    case "submitted": return { label: "Sent", tone: "info" };
    case "accepted": return { label: "Accepted", tone: "info" };
    case "paid": return { label: "Paid", tone: "ok" };
    default: return { label: status, tone: "muted" };
  }
}
