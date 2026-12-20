import { beforeAll, describe, expect, it } from "vitest";
import { freshDb } from "../../test/db";
import { zonedParts } from "@/domain/time";
import { acceptPlanItem, planProcedure } from "./chart";
import { advanceCase } from "./cases";
import { getClaim, listClaims } from "./claims";

let t: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => { t = await freshDb(new Date("2026-12-15T15:00:00Z")); });

describe("calendar dates use the practice time zone, not UTC", () => {
  it("a crown delivered at 9:14 PM on Dec 18 in Los Angeles has service date 2026-12-18", async () => {
    const tz = (await t.db.practice.findFirstOrThrow()).timeZone;
    expect(tz).toBe("America/Los_Angeles");
    const deliveredAt = new Date("2026-12-19T05:14:00Z"); // 9:14 PM PST on Dec 18, which is already Dec 19 in UTC
    expect(zonedParts(deliveredAt, tz).date).toBe("2026-12-18");

    const itemId = await planProcedure(t.dentist, t.ids.scenario.recallB, "36", "SR-401");
    const caseId = (await acceptPlanItem(t.dentist, itemId))!;
    for (const e of ["SCAN_RECEIVED", "DESIGN_READY"] as const) await advanceCase(t.lab, caseId, e);
    await advanceCase(t.dentist, caseId, "DESIGN_APPROVED");
    for (const e of ["QUEUED", "PRINT_STARTED", "PRINT_DONE", "WASH_DONE", "CURE_DONE"] as const) await advanceCase(t.lab, caseId, e);
    await advanceCase(t.dentist, caseId, "DELIVERED", undefined, { now: deliveredAt });

    const claim = await t.db.claim.findFirstOrThrow({ where: { caseId } });
    expect(claim.dateOfService).toBe("2026-12-18");
    const listed = (await listClaims(t.front)).find((c) => c.id === claim.id)!;
    expect(listed.dateOfService).toBe("2026-12-18");
  });

  it("a claim with no stored service date shows the creation day in the practice zone on the list and on the claim", async () => {
    const patientId = (await t.db.patient.findFirstOrThrow()).id;
    const createdAt = new Date("2026-12-19T05:14:00Z"); // 9:14 PM on Dec 18 in Los Angeles
    const c = await t.db.claim.create({ data: { patientId, carrier: "Self pay", status: "draft", createdAt, dateOfService: null, lines: { create: { procedureCode: "SR-201", tooth: null, feeCents: 11000, materialCostCents: 0 } } } });
    expect((await listClaims(t.front)).find((x) => x.id === c.id)!.dateOfService).toBe("2026-12-18");
    expect((await getClaim(t.front, c.id))!.claim.dateOfService).toBe("2026-12-18");
  });
});

describe("daylight saving", () => {
  it("8:30 PM PDT on Sep 17 is Sep 17 locally even though UTC says Sep 18", () => {
    expect(zonedParts(new Date("2026-09-18T03:30:00Z"), "America/Los_Angeles").date).toBe("2026-09-17");
    expect(zonedParts(new Date("2026-09-18T07:30:00Z"), "America/Los_Angeles").date).toBe("2026-09-18");
  });
});
