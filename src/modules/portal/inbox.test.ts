import { beforeAll, describe, expect, it } from "vitest";
import { freshDb } from "../../../test/db";
import { ForbiddenError } from "@/lib/permissions";
import { getAging } from "@/server/billing";
import { listInbox, replyToRequest } from "./inbox";

let t: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => { t = await freshDb(new Date()); });

describe("portal inbox", () => {
  it("seeds a realistic mix of requests with status", async () => {
    const d = await listInbox(t.front);
    expect(d.items.length).toBeGreaterThanOrEqual(6);
    expect(new Set(d.items.map((i) => i.kind))).toEqual(expect.objectContaining(new Set(["reschedule", "refill_question", "billing_question", "new_patient_form"])));
    expect(d.items.some((i) => i.status === "open")).toBe(true);
    expect(d.items.some((i) => i.status === "replied")).toBe(true);
  });
  it("saves a reply once, closes the request and audits it; the lab cannot reply", async () => {
    const open = (await listInbox(t.front)).items.find((i) => i.status === "open")!;
    await expect(replyToRequest(t.lab, open.id, "Hello")).rejects.toBeInstanceOf(ForbiddenError);
    await expect(replyToRequest(t.front, open.id, " ")).rejects.toThrow();
    await replyToRequest(t.front, open.id, "Thursday at 9 works. See you then.");
    const after = (await listInbox(t.front)).items.find((i) => i.id === open.id)!;
    expect(after).toMatchObject({ status: "replied", reply: "Thursday at 9 works. See you then." });
    await expect(replyToRequest(t.front, open.id, "Second reply")).rejects.toThrow(/already has a reply/);
    expect(await t.db.auditLog.count({ where: { action: "reply", entityId: open.id } })).toBe(1);
  });
});

describe("aging report", () => {
  it("spans all four buckets and the buckets add up to the total", async () => {
    const { rows, totals } = await getAging(t.front);
    for (const b of ["0-30", "31-60", "61-90", "90+"] as const) expect(totals[b]).toBeGreaterThan(0);
    expect(totals["0-30"] + totals["31-60"] + totals["61-90"] + totals["90+"]).toBe(totals.total);
    expect(rows.reduce((s, r) => s + r.total, 0)).toBe(totals.total);
    expect(rows.some((r) => r["90+"] > 0)).toBe(true);
  });
});
