import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createDb, type Db } from "@/db/client";
import { runMigrations, seed } from "@/db/seed";
import * as s from "@/db/schema";
import type { Actor } from "@/auth/audit";
import { ForbiddenError } from "@/auth/permissions";
import { getToday, markRecallContacted, signNote, type TodaySection } from "./today";
import { verifyUpcoming } from "./eligibility";
import { paletteSearch } from "./search";

const front: Actor = { id: "u_front", name: "Sam Okafor", role: "front_desk" };
const dentist: Actor = { id: "u_dentist", name: "Dr. Priya Raman", role: "dentist" };
const now = new Date("2026-12-15T07:00:00");
let db: Db;
const get = (all: TodaySection[], id: TodaySection["id"]) => all.find((x) => x.id === id)!;

beforeAll(async () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "sp-td-")), "t.db");
  const made = createDb("file:" + f.split(path.sep).join("/"));
  db = made.db;
  (globalThis as unknown as { __practiceDb: unknown }).__practiceDb = made;
  await runMigrations(db);
  await seed(db, { now });
}, 60000);

describe("today board", () => {
  it("shows unverified insurance, unscheduled treatment and a denied claim", async () => {
    const t = await getToday(front, now);
    expect(get(t, "insurance").total).toBeGreaterThan(0);
    expect(get(t, "unscheduled").items.length).toBeGreaterThan(0);
    expect(get(t, "claims").items.some((i) => i.detail.startsWith("Denied"))).toBe(true);
    expect(get(t, "recalls").total).toBe(3);
    expect(t.find((x) => x.id === "notes")).toBeUndefined(); // front desk has no medical access
  });
  it("shrinks as work is done", async () => {
    await verifyUpcoming(front, { now });
    expect(get(await getToday(front, now), "insurance").items.some((i) => i.detail.includes("Annual maximum used up"))).toBe(true);
    await markRecallContacted(front, "rc_1");
    expect(get(await getToday(front, now), "recalls").total).toBe(2);
    await expect(signNote(front, "note_1")).rejects.toBeInstanceOf(ForbiddenError);
    await signNote(dentist, "note_1");
    expect(get(await getToday(dentist, now), "notes").total).toBe(1);
  });
  it("searches a few thousand patients under 150 ms and keeps the search text out of the audit log", async () => {
    const bulk = Array.from({ length: 3000 }, (_, i) => ({ id: `pt_${1000 + i}`, firstName: `Test${i}`, lastName: `Fictional${String(i).padStart(4, "0")}`, birthDate: "1990-01-01", sex: "F" }));
    for (let i = 0; i < bulk.length; i += 500) await db.insert(s.patients).values(bulk.slice(i, i + 500));
    const t0 = performance.now();
    const r = await paletteSearch(front, "Fictional29");
    expect(performance.now() - t0).toBeLessThan(150);
    expect(r.patients).toHaveLength(8);
    const last = (await db.select().from(s.auditLog)).at(-1)!;
    expect(last.detail).not.toContain("Fictional");
  });
});
