import { beforeAll, describe, expect, it } from "vitest";
import { freshDb } from "../../../test/db";
import { ForbiddenError } from "@/lib/permissions";
import { runUnscoped, runWithPractice } from "@/server/tenancy";
import { ValidationError } from "@/server/validate";
import { addOperatory, addProvider, finishSetup, getSetup } from "./setup";
import { acceptInvitation, createPractice, findInvitation } from "./signup";
import { changeRole, invite, listTeam, setActive } from "./team";

let t: Awaited<ReturnType<typeof freshDb>>;
const good = { practiceName: "North Hill Dental", timeZone: "America/Denver", name: "Dr. Ada Lin", email: "Ada@NorthHill.test", password: "correct horse battery" };

beforeAll(async () => { t = await freshDb(new Date("2026-12-15T15:00:00Z")); });

describe("creating a practice", () => {
  it("creates an empty practice whose first user is its administrator", async () => {
    const { practiceId, userId } = await createPractice(good);
    const u = await runUnscoped(() => t.db.user.findUniqueOrThrow({ where: { id: userId } }));
    expect(u).toMatchObject({ role: "ADMIN", email: "ada@northhill.test", practiceId, active: true });
    expect(u.passwordHash).not.toContain(good.password);
    await runWithPractice(practiceId, async () => {
      expect(await t.db.patient.count()).toBe(0);
      expect(await t.db.appointment.count()).toBe(0);
      expect(await t.db.case.count()).toBe(0);
      expect(await t.db.operatory.count()).toBe(0);
    });
    const p = await runUnscoped(() => t.db.practice.findUniqueOrThrow({ where: { id: practiceId } }));
    expect(p.onboardedAt).toBeNull();
    expect(p.slug).toBe("north-hill-dental");
  });
  it("refuses a duplicate email, a weak password and a bad time zone", async () => {
    await expect(createPractice({ ...good, practiceName: "Other" })).rejects.toThrow(/already exists/);
    await expect(createPractice({ ...good, email: "b@x.test", password: "short" })).rejects.toBeInstanceOf(ValidationError);
    await expect(createPractice({ ...good, email: "c@x.test", password: "password1234" })).rejects.toThrow(/common/);
    await expect(createPractice({ ...good, email: "d@x.test", timeZone: "Mars/Olympus" })).rejects.toThrow(/time zone/i);
  });
});

describe("setting up and inviting", () => {
  let practiceId: string, admin: { id: string; role: "ADMIN"; name: string };
  beforeAll(async () => {
    const u = await runUnscoped(() => t.db.user.findUniqueOrThrow({ where: { email: "ada@northhill.test" } }));
    practiceId = u.practiceId; admin = { id: u.id, role: "ADMIN", name: u.name };
  });

  it("needs a chair and a provider before setup can finish, and the second practice never sees the first", async () => {
    await runWithPractice(practiceId, async () => {
      await expect(finishSetup(admin)).rejects.toThrow(/chair/);
      await addOperatory(admin, { name: "Room 1" });
      await expect(addOperatory(admin, { name: "room 1" })).rejects.toThrow(/already/);
      await expect(finishSetup(admin)).rejects.toThrow(/provider/);
      await addProvider(admin, { name: "Dr. Ada Lin", kind: "dentist" });
      await finishSetup(admin);
      const s = await getSetup(admin);
      expect(s.operatories.map((o) => o.name)).toEqual(["Room 1"]);
      expect(s.practice.onboardedAt).not.toBeNull();
    });
    // the seeded demo practice has its own chairs and none of these
    const demo = await runUnscoped(() => t.db.practice.findFirstOrThrow({ where: { slug: null } }));
    const demoOps = await runWithPractice(demo.id, () => t.db.operatory.findMany());
    expect(demoOps.some((o) => o.name === "Room 1")).toBe(false);
  });
  it("only an administrator can manage the team", async () => {
    await runWithPractice(practiceId, async () => {
      await expect(listTeam({ ...admin, role: "FRONT_DESK" })).rejects.toBeInstanceOf(ForbiddenError);
      await expect(invite({ ...admin, role: "DENTIST" }, { email: "x@y.test", role: "ADMIN" }, "http://x")).rejects.toBeInstanceOf(ForbiddenError);
    });
  });
  it("an invitation works once, joins the right practice with the right role, and expires", async () => {
    const { link } = await runWithPractice(practiceId, () => invite(admin, { email: "Sam@NorthHill.test", role: "FRONT_DESK" }, "http://localhost"));
    const token = link.split("/invite/")[1];
    expect((await findInvitation(token))?.email).toBe("sam@northhill.test");
    expect(await findInvitation(token, new Date(Date.now() + 8 * 86_400_000))).toBeNull(); // past 7 days
    expect(await findInvitation("not-a-real-token-not-a-real-token-xx")).toBeNull();
    await expect(acceptInvitation(token, { name: "Sam", password: "short" })).rejects.toBeInstanceOf(ValidationError);
    const done = await acceptInvitation(token, { name: "Sam Ortiz", password: "another long passphrase" });
    expect(done.email).toBe("sam@northhill.test");
    const sam = await runUnscoped(() => t.db.user.findUniqueOrThrow({ where: { email: "sam@northhill.test" } }));
    expect(sam).toMatchObject({ role: "FRONT_DESK", practiceId });
    await expect(acceptInvitation(token, { name: "Sam Again", password: "another long passphrase" })).rejects.toThrow(/not valid/);
    // the token itself is not stored
    const row = await runUnscoped(() => t.db.invitation.findFirstOrThrow({ where: { email: "sam@northhill.test" } }));
    expect(row.tokenHash).not.toContain(token);
  });
  it("keeps at least one administrator and blocks self changes", async () => {
    await runWithPractice(practiceId, async () => {
      await expect(changeRole(admin, admin.id, "DENTIST")).rejects.toThrow(/own role/);
      await expect(setActive(admin, admin.id, false)).rejects.toThrow(/yourself/);
      const sam = await t.db.user.findUniqueOrThrow({ where: { email: "sam@northhill.test" } });
      await changeRole(admin, sam.id, "ADMIN");
      await changeRole(admin, sam.id, "FRONT_DESK");
      await setActive(admin, sam.id, false);
      expect((await t.db.user.findUniqueOrThrow({ where: { id: sam.id } })).active).toBe(false);
    });
  });
  it("cannot touch a user of another practice", async () => {
    const demoUser = await runUnscoped(() => t.db.user.findFirstOrThrow({ where: { email: "dentist@demo.test" } }));
    await runWithPractice(practiceId, async () => {
      await expect(changeRole(admin, demoUser.id, "FRONT_DESK")).rejects.toThrow(/not found/i);
      await expect(setActive(admin, demoUser.id, false)).rejects.toThrow(/not found/i);
    });
  });
});
