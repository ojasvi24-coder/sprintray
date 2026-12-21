import { beforeAll, describe, expect, it } from "vitest";
import { freshDb } from "../../test/db";
import { runCopilot } from "@/modules/ai/orchestrator";
import { mockProvider } from "@/modules/ai/mockProvider";
import { isFree } from "./availability";
import { confirmBooking, planBooking, resolveCommand } from "./commandBar";
import { startProgress } from "./startProgress";

let t: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => { t = await freshDb(new Date("2026-12-15T15:00:00Z")); });

const visit = { kind: "Cleaning and exam", minutes: 60 };
const noWhen = { date: null, part: null, minute: null };

describe("command bar booking plan", () => {
  it("proposes a free slot and books nothing until confirmed", async () => {
    const p = await t.db.patient.findFirstOrThrow({ orderBy: { lastName: "asc" } });
    const before = await t.db.appointment.count();
    const plan = await planBooking(t.front, { name: "", patientId: p.id, when: { date: "2027-03-09", part: "morning", minute: null }, visit });
    expect(plan.status).toBe("ok");
    if (plan.status !== "ok") return;
    expect(await t.db.appointment.count()).toBe(before);
    expect(await isFree(t.db, plan.option.operatoryId, plan.option.providerId, new Date(plan.option.startsAt), 60)).toBe(true);
    const r = await confirmBooking(t.front, { patientId: p.id, ...plan.option, kind: plan.kind });
    expect(r.date).toBe("2027-03-09");
    expect(await t.db.appointment.count()).toBe(before + 1);
  });

  it("lists matches when the name is ambiguous and says when nobody matches", async () => {
    const people = await t.db.patient.findMany({ take: 200 });
    const dup = people.find((a) => people.some((b) => b.id !== a.id && b.lastName === a.lastName));
    if (dup) {
      const plan = await planBooking(t.front, { name: dup.lastName, when: noWhen, visit });
      expect(plan.status).toBe("ambiguous");
    }
    expect((await planBooking(t.front, { name: "Zzyzx Qwerty", when: noWhen, visit })).status).toBe("no_patient");
  });

  it("offers the nearest options when nothing fits", async () => {
    const p = await t.db.patient.findFirstOrThrow();
    const plan = await planBooking(t.front, { name: "", patientId: p.id, when: { date: "2027-03-13", part: null, minute: null }, visit }); // a Saturday
    expect(plan.status).toBe("none");
    if (plan.status === "none") { expect(plan.reason).toMatch(/free/); expect(plan.others.length).toBeGreaterThan(0); }
  });

  it("refuses roles that cannot write the schedule", async () => {
    expect((await planBooking(t.lab, { name: "a", when: noWhen, visit })).status).toBe("forbidden");
  });

  it("resolves each verb without acting", async () => {
    const p = await t.db.patient.findFirstOrThrow({ orderBy: { lastName: "asc" } });
    const name = `${p.firstName} ${p.lastName}`;
    expect((await resolveCommand(t.front, `book ${name} 2027-03-10 morning`)).kind).toBe("book");
    expect((await resolveCommand(t.front, `open ${name}'s chart`)).kind).toBe("chart");
    expect((await resolveCommand(t.front, "show denied claims")).kind).toMatch(/denied|link/);
    expect((await resolveCommand(t.front, "show unpaid balances")).kind).toBe("link");
    expect((await resolveCommand(t.front, "show cases with the lab")).kind).toMatch(/link|none/);
    expect((await resolveCommand(t.front, "go to schedule")).kind).toBe("go");
    expect((await resolveCommand(t.front, "blorp the flarn")).kind).toBe("none");
  });
});

describe("Copilot proposals fit the schedule", () => {
  const asks = ["Find gaps on 2027-03-10", "Find gaps on 2027-03-11 for 45 min", "Who should I call to fill 2027-03-12's 2pm gap?", "Find a 90 min gap on 2027-03-15"];
  for (const ask of asks) {
    it(`every proposed booking passes the conflict check: ${ask}`, async () => {
      const r = await runCopilot(t.front, [{ role: "user", content: ask }], () => {}, mockProvider);
      for (const pr of r.proposals.filter((x) => x.type === "book_appointment")) {
        const x = pr.payload as { operatoryId: string; providerId: string; startsAt: string; minutes: number };
        expect(await isFree(t.db, x.operatoryId, x.providerId, new Date(x.startsAt), x.minutes)).toBe(true);
      }
    });
  }
  it("a refused slot comes back as an error with no proposal", async () => {
    const { TOOLS } = await import("@/modules/ai/tools");
    const tool = TOOLS.find((x) => x.name === "propose_booking")!;
    const p = await t.db.patient.findFirstOrThrow();
    const taken = await t.db.appointment.findFirstOrThrow({ where: { startsAt: { gt: new Date() } } });
    const out = await tool.run(t.front, { patientId: p.id, operatoryId: taken.operatoryId, providerId: taken.providerId, startsAt: taken.startsAt.toISOString(), minutes: 60, kind: "Cleaning" });
    expect(out.proposal).toBeUndefined();
    expect(JSON.stringify(out.data)).toContain("slot_not_free");
  });
});

describe("Start here is per visitor", () => {
  it("a new visitor sees zero of six while another visitor's work counts for them alone", async () => {
    const base = { actorId: t.front.id, role: "front" };
    await t.db.auditLog.create({ data: { ...base, action: "create", entity: "tooth_condition", sessionId: "visitor-a" } });
    expect((await startProgress("visitor-a")).chart).toBe(true);
    expect(Object.values(await startProgress("visitor-b")).filter(Boolean)).toHaveLength(0);
  });
});
