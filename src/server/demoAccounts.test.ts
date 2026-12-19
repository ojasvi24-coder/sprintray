import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { freshDb } from "../../test/db";
import { resolveSwitch, switchOptions } from "./demoAccounts";

let t: Awaited<ReturnType<typeof freshDb>>;
let practiceId: string;
const prev = process.env.DEMO_MODE;
beforeAll(async () => { process.env.DEMO_MODE = "true"; t = await freshDb(new Date("2026-12-15T15:00:00Z")); practiceId = (await t.db.practice.findFirstOrThrow()).id; });
afterAll(() => { process.env.DEMO_MODE = prev; });

describe("demo role switcher", () => {
  it("is built from the practice's providers, including ones added in setup", async () => {
    await t.db.provider.create({ data: { practiceId, name: "Dr. Setup Added", kind: "dentist" } });
    const names = (await switchOptions(practiceId)).map((o) => o.name);
    expect(names).toContain("Dr. Priya Raman");
    expect(names).toContain("Dr. Setup Added");
  });
  it("makes a demo login for a provider that has none, and reuses it", async () => {
    const p = await t.db.provider.findFirstOrThrow({ where: { name: "Dr. Setup Added" } });
    const a = await resolveSwitch(practiceId, `provider:${p.id}`);
    const b = await resolveSwitch(practiceId, `provider:${p.id}`);
    expect(a).toEqual(b);
    expect(a.homePath).toBe("/dentist");
    const user = await t.db.user.findUniqueOrThrow({ where: { email: a.email } });
    expect(user.role).toBe("DENTIST");
    expect((await t.db.provider.findUniqueOrThrow({ where: { id: p.id } })).userId).toBe(user.id);
  });
  it("switches to the seeded dentist", async () => {
    const p = await t.db.provider.findFirstOrThrow({ where: { name: "Dr. Priya Raman" } });
    expect((await resolveSwitch(practiceId, `provider:${p.id}`)).email).toBe("dentist@demo.test");
  });
  it("never offers or switches to a real account, and is off outside demo mode", async () => {
    const u = await t.db.user.create({ data: { practiceId, email: "real@clinic.example", passwordHash: "x", name: "Dr. Real", role: "DENTIST", homePath: "/dentist" } });
    const real = await t.db.provider.create({ data: { practiceId, name: "Dr. Real", kind: "dentist", userId: u.id } });
    expect((await switchOptions(practiceId)).map((o) => o.name)).not.toContain("Dr. Real");
    await expect(resolveSwitch(practiceId, `provider:${real.id}`)).rejects.toThrow(/real account/);
    process.env.DEMO_MODE = "false";
    expect(await switchOptions(practiceId)).toEqual([]);
    await expect(resolveSwitch(practiceId, `provider:${real.id}`)).rejects.toThrow(/demo mode/);
    process.env.DEMO_MODE = "true";
  });
});
