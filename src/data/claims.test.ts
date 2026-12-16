import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { createDb, type Db } from "@/db/client";
import { runMigrations, seed } from "@/db/seed";
import * as s from "@/db/schema";
import type { Actor } from "@/auth/audit";
import { ForbiddenError } from "@/auth/permissions";
import { attachRecord, decideAppeal, draftAppeal, getClaim, listClaims, saveNarrative, submitClaim } from "./claims";

const front: Actor = { id: "u_front", name: "Sam Okafor", role: "front_desk" };
const dentist: Actor = { id: "u_dentist", name: "Dr. Priya Raman", role: "dentist" };
const lab: Actor = { id: "u_lab", name: "Dana Whitfield", role: "lab_tech" };
let db: Db;

beforeAll(async () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "sp-cl-")), "t.db");
  const made = createDb("file:" + f.split(path.sep).join("/"));
  db = made.db;
  (globalThis as unknown as { __practiceDb: unknown }).__practiceDb = made;
  await runMigrations(db);
  await seed(db, { now: new Date() });
}, 60000);

describe("claim shield and clearinghouse (demo)", () => {
  it("catches the missing X-ray and the frequency conflict, then sends once fixed", async () => {
    const before = (await getClaim(front, "clm_shield"))!;
    expect(before.issues.map((i) => i.ruleId)).toEqual(expect.arrayContaining(["xray", "narrative", "frequency"]));
    await expect(submitClaim(front, "clm_shield")).rejects.toThrow(/Claim Shield/);
    await attachRecord(front, "clm_shield", "xray");
    await saveNarrative(front, "clm_shield", "Crown fractured through the margin with recurrent decay; replacement required.");
    expect((await submitClaim(front, "clm_shield")).reference).toMatch(/^DEMO-/);
    const [c] = await db.select().from(s.claims).where(eq(s.claims.id, "clm_shield"));
    expect(c.status).toBe("submitted");
    await expect(submitClaim(front, "clm_shield")).rejects.toThrow(/already been sent/);
  });
  it("drafts an appeal that is only saved when a person accepts it", async () => {
    const id = await draftAppeal(front, "clm_denied");
    let [c] = await db.select().from(s.claims).where(eq(s.claims.id, "clm_denied"));
    expect(c.appealDraft).toBeNull();
    await decideAppeal(front, id, true);
    [c] = await db.select().from(s.claims).where(eq(s.claims.id, "clm_denied"));
    expect(c.appealDraft).toContain("reconsideration");
    const [a] = await db.select().from(s.aiActions).where(eq(s.aiActions.id, id));
    expect(a).toMatchObject({ status: "approved", approvedBy: "u_front", promptVersion: "appeal-v1", mode: "mock" });
    expect(a.input && a.decidedAt).toBeTruthy();
  });
  it("lets the dentist read but not send, and keeps the lab out", async () => {
    expect((await listClaims(dentist)).length).toBeGreaterThan(0);
    await expect(submitClaim(dentist, "clm_denied")).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listClaims(lab)).rejects.toBeInstanceOf(ForbiddenError);
  });
});
