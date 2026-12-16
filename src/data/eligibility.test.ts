import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq, sql } from "drizzle-orm";
import { createDb, type Db } from "@/db/client";
import { runMigrations, seed } from "@/db/seed";
import * as s from "@/db/schema";
import type { Actor } from "@/auth/audit";
import { ForbiddenError } from "@/auth/permissions";
import { verifyUpcoming, latestSnapshots, snapshotIssues } from "./eligibility";
import { getScheduleWindow } from "./schedule";

const front: Actor = { id: "u_front", name: "Sam Okafor", role: "front_desk" };
const lab: Actor = { id: "u_lab", name: "Dana Whitfield", role: "lab_tech" };
const now = new Date("2026-12-15T07:00:00");
let db: Db;

beforeAll(async () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "sp-el-")), "t.db");
  const made = createDb("file:" + f.split(path.sep).join("/"));
  db = made.db;
  (globalThis as unknown as { __practiceDb: unknown }).__practiceDb = made;
  await runMigrations(db);
  await seed(db, { now });
}, 60000);

describe("eligibility copilot (demo adapter)", () => {
  it("verifies the next 48 hours, flags the exhausted maximum and does not repeat fresh checks", async () => {
    const r = await verifyUpcoming(front, { now });
    expect(r.checked).toBeGreaterThan(0);
    expect(r.attention).toBeGreaterThan(0);
    const [appt] = await db.select().from(s.appointments).where(eq(s.appointments.id, "ap_maxed"));
    const snap = (await latestSnapshots(db, [appt.patientId])).get(appt.patientId)!;
    expect(snap.status).toBe("attention");
    expect(snapshotIssues(snap)).toContain("Annual maximum used up");
    expect(snap.mode).toBe("demo");
    expect((await verifyUpcoming(front, { now })).checked).toBe(0);
  });
  it("keeps every version", async () => {
    const later = new Date(now.getTime() + 25 * 3600_000);
    await verifyUpcoming(front, { now: later });
    const versions = (await db.select().from(s.benefitSnapshots)).map((x) => x.version);
    expect(Math.max(...versions)).toBeGreaterThanOrEqual(2);
  });
  it("is closed to roles without permission", async () => {
    await expect(verifyUpcoming(lab, { now })).rejects.toBeInstanceOf(ForbiddenError);
    expect((await getScheduleWindow(lab)).appointments.every((a) => a.benefitAlert === null)).toBe(true);
  });
  it("cannot edit or delete audit events", async () => {
    await expect(db.run(sql`update audit_log set action = 'x'`)).rejects.toThrow();
    await expect(db.run(sql`delete from audit_log`)).rejects.toThrow();
  });
});
