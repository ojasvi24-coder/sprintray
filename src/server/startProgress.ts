import { getDb } from "./db";

export type StepId = "chart" | "note" | "case" | "claim" | "payment" | "booking";
/**
 * Which guided steps have been done in this practice. It reads the audit log, which records every change and every claim view,
 * so a step ticks itself as soon as someone does it. The seed writes no audit rows, so a freshly reset practice starts at zero.
 */
export async function startProgress(): Promise<Record<StepId, boolean>> {
  const db = getDb();
  const rows = await db.auditLog.findMany({
    where: { OR: [
      { entity: "tooth_condition", action: "create" },
      { entity: "clinical_note", action: { in: ["create", "update"] } },
      { entity: "case", action: "update", detail: "DELIVERED" },
      { entity: "claim", action: "read" },
      { entity: "ledger_entry", action: "create" },
      { entity: "appointment", action: { in: ["conflict", "create"] } },
    ] },
    select: { entity: true, action: true, detail: true },
    distinct: ["entity", "action", "detail"],
    take: 200,
  });
  const has = (f: (r: (typeof rows)[number]) => boolean) => rows.some(f);
  return {
    chart: has((r) => r.entity === "tooth_condition"),
    note: has((r) => r.entity === "clinical_note" && (r.action === "create" || r.detail === "signed")),
    case: has((r) => r.entity === "case"),
    claim: has((r) => r.entity === "claim"),
    payment: has((r) => r.entity === "ledger_entry"),
    booking: has((r) => r.entity === "appointment"),
  };
}
