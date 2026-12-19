import { beforeAll, describe, expect, it } from "vitest";
import { freshDb } from "../../test/db";
import { ForbiddenError } from "@/lib/permissions";
import { verifyUpcoming } from "./eligibility";
import { paletteSearch } from "./search";
import { getToday, markRecallContacted, signNote, type TodaySection } from "./today";

const now = new Date("2026-12-15T15:00:00Z");
let t: Awaited<ReturnType<typeof freshDb>>;
const get = (all: TodaySection[], id: TodaySection["id"]) => all.find((x) => x.id === id)!;
beforeAll(async () => { t = await freshDb(now); });

describe("today board", () => {
  it("shows unverified insurance, unscheduled treatment and a denied claim", async () => {
    const board = await getToday(t.front, now);
    expect(get(board, "insurance").total).toBeGreaterThan(0);
    expect(get(board, "unscheduled").items.length).toBeGreaterThan(0);
    expect(get(board, "claims").items.some((i) => i.detail.startsWith("Denied"))).toBe(true);
    expect(get(board, "recalls").total).toBeGreaterThanOrEqual(3); // three scenario recalls plus generated ones
    expect(board.find((x) => x.id === "notes")).toBeUndefined(); // the front desk cannot read notes
  });
  it("shrinks as work is done", async () => {
    await verifyUpcoming(t.front, { now });
    expect(get(await getToday(t.front, now), "insurance").items.some((i) => i.detail.includes("Annual maximum used up"))).toBe(true);
    const before = get(await getToday(t.front, now), "recalls").total;
    const recall = await t.db.recall.findFirstOrThrow({ where: { status: "due" } });
    await markRecallContacted(t.front, recall.id);
    expect(get(await getToday(t.front, now), "recalls").total).toBe(before - 1);
    const note = await t.db.clinicalNote.findFirstOrThrow();
    await expect(signNote(t.front, note.id)).rejects.toBeInstanceOf(ForbiddenError);
    await signNote(t.dentist, note.id);
    expect(get(await getToday(t.dentist, now), "notes").total).toBe(1);
  });
  it("searches a few thousand patients quickly and keeps the search text out of the audit log", async () => {
    const practiceId = (await t.db.practice.findFirstOrThrow()).id;
    await t.db.patient.createMany({ data: Array.from({ length: 3000 }, (_, i) => ({ practiceId, firstName: `Test${i}`, lastName: `Fictional${String(i).padStart(4, "0")}`, birthDate: "1990-01-01", sex: "F" })) });
    const t0 = performance.now();
    const r = await paletteSearch(t.front, "Fictional29");
    expect(performance.now() - t0).toBeLessThan(500);
    expect(r.patients).toHaveLength(8);
    const last = (await t.db.auditLog.findFirstOrThrow({ orderBy: { at: "desc" } }));
    expect(last.detail).not.toContain("Fictional");
  });
});

describe("note signing rules", () => {
  it("refuses to sign a structured note with an empty or placeholder section, then signs when complete", async () => {
    const { signSoapNote } = await import("@/modules/clinical/server");
    const patient = await t.db.patient.findFirstOrThrow();
    const base = { patientId: patient.id, subjective: "Reports cold sensitivity.", objective: "Percussion negative.", assessment: "Clinician to complete", plan: "Recheck in 2 weeks.", draftWasEdited: true };
    await expect(signSoapNote(t.dentist, base)).rejects.toThrow(/Assessment/);
    await expect(signSoapNote(t.dentist, { ...base, assessment: "" })).rejects.toThrow(/Assessment/);
    const ok = await signSoapNote(t.dentist, { ...base, assessment: "Reversible pulpitis suspected by clinician." });
    const row = await t.db.clinicalNote.findUniqueOrThrow({ where: { id: ok.id } });
    expect(row.signedAt).not.toBeNull();
  });
  it("refuses to sign a stored unsigned note that still has a section marked not recorded", async () => {
    const patient = await t.db.patient.findFirstOrThrow();
    const n = await t.db.clinicalNote.create({ data: { patientId: patient.id, author: "Dr. Test", createdAt: now, body: "S: x\nO: [not recorded]\nA: a\nP: p" } });
    await expect(signNote(t.dentist, n.id)).rejects.toThrow(/Objective/);
  });
});
