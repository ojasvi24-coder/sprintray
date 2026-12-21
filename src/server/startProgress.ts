import { getDb } from "./db";
import { visitorId } from "./visitor";

export type StepId = "chart" | "note" | "case" | "claim" | "payment" | "booking";
/**
 * Which guided steps this demo visitor has done. It reads the audit log rows tagged with the visitor's cookie, so other people on
 * the same demo and the seeded data do not count, and a step ticks itself as soon as the visitor does it. The seed writes no audit
 * rows and a reset empties the log, so a new visitor starts at zero.
 */
export async function startProgress(vid?: string | null): Promise<Record<StepId, boolean>> {
  const db = getDb();
  const sessionId = vid === undefined ? await visitorId() : vid;
  const rows = await db.auditLog.findMany({
    where: { sessionId, OR: [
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
