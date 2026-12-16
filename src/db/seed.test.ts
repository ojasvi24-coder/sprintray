import { describe, expect, it, beforeAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createDb, type Db } from "./client";
import { runMigrations, seed } from "./seed";
import * as s from "./schema";
import { CASE_STATES } from "@/domain/caseMachine";

let db: Db;
beforeAll(async () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "sp-")), "t.db");
  db = createDb("file:" + f.split(path.sep).join("/")).db;
  await runMigrations(db);
  await seed(db, { now: new Date("2026-12-15T07:00:00") });
});

const overlaps = (a: { startsAt: string; endsAt: string }, b: { startsAt: string; endsAt: string }) => a.startsAt < b.endsAt && b.startsAt < a.endsAt;

describe("seed integrity", () => {
  it("has 30 patients sourced from Synthea, no identifiers beyond name and city", async () => {
    const p = await db.select().from(s.patients);
    expect(p).toHaveLength(30);
    expect(p.every((x) => x.syntheaId && x.syntheaId.length > 20)).toBe(true);
    expect(Object.keys(p[0])).not.toContain("ssn");
  });
  it("covers every case state and includes a reprint", async () => {
    const c = await db.select().from(s.cases);
    for (const st of CASE_STATES) expect(c.some((x) => x.state === st), st).toBe(true);
    expect(c.some((x) => x.reprintCount > 0)).toBe(true);
  });
  it("has messy appointment and claim statuses", async () => {
    const a = new Set((await db.select().from(s.appointments)).map((x) => x.status));
    for (const st of ["no_show", "cancelled", "rescheduled", "completed", "scheduled"]) expect(a.has(st as never), st).toBe(true);
    expect((await db.select().from(s.claims)).some((x) => x.status === "rejected")).toBe(true);
  });
  it("never double-books an operatory or a provider", async () => {
    const live = (await db.select().from(s.appointments)).filter((a) => !["cancelled", "rescheduled", "no_show"].includes(a.status));
    for (const key of ["operatoryId", "providerId"] as const) {
      const g = new Map<string, typeof live>();
      for (const a of live) g.set(a[key], [...(g.get(a[key]) ?? []), a]);
      for (const [k, list] of g) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) expect(overlaps(list[i], list[j]), `${key} ${k}`).toBe(false);
    }
  });
  it("seeds the hero flow: today 10:00 crown appointment linked to a planned case", async () => {
    const [a] = await db.select().from(s.appointments).where((await import("drizzle-orm")).eq(s.appointments.id, "ap_hero"));
    expect(new Date(a.startsAt).getHours()).toBe(10);
    const [c] = await db.select().from(s.cases).where((await import("drizzle-orm")).eq(s.cases.id, a.caseId!));
    expect(c.state).toBe("planned"); expect(c.indication).toBe("crown"); expect(c.sameDay).toBe(true);
  });
  it("attaches imaging with license and source for every asset", async () => {
    const im = await db.select().from(s.imagingAssets);
    expect(im.filter((x) => x.kind !== "mesh").length).toBe(40);
    expect(im.filter((x) => x.kind === "mesh").length).toBe(8);
    expect(im.every((x) => x.license && x.sourceUrl.startsWith("http"))).toBe(true);
  });
  it("gives every case a scan mesh, and the hero's mesh is a lower left molar", async () => {
    const { eq } = await import("drizzle-orm");
    const cs = await db.select().from(s.cases);
    const ids = new Set((await db.select().from(s.imagingAssets).where(eq(s.imagingAssets.kind, "mesh"))).map((m) => m.id));
    expect(cs.every((c) => c.meshAssetId && ids.has(c.meshAssetId))).toBe(true);
    const meshes = (await import("../data/meshes.json")).default.meshes;
    const hero = cs.find((c) => c.id === "case_01")!;
    expect(meshes.find((m) => m.id === hero.meshAssetId)!.annotations.some((a) => a.quadrant === "LL" && a.tooth === 6)).toBe(true);
    const toothRows = await db.select().from(s.treatmentItems).where(eq(s.treatmentItems.id, "ti_case_1"));
    expect(toothRows[0].tooth).toBe("36");
  });
  it("traces resin lots to patients for printed cases", async () => {
    const u = await db.select().from(s.materialUses);
    expect(u.length).toBeGreaterThan(3);
    expect(u.every((x) => x.patientId && x.lotId)).toBe(true);
  });
});
