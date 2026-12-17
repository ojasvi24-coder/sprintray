import fs from "node:fs";
import pg from "pg";
import { beforeAll, describe, expect, it } from "vitest";
import { freshDb } from "../../test/db";
import { TEST_DATABASE_URL } from "../../test/db-url";

const MIGRATION = fs.readFileSync("prisma/migrations/20261217120000_repoint_legacy_scan_assets/migration.sql", "utf-8");
let t: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => { t = await freshDb(new Date("2026-12-15T15:00:00Z")); });

async function runMigration() {
  const client = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await client.connect();
  try { await client.query(MIGRATION); } finally { await client.end(); }
}

describe("migration that repoints scan assets from the removed dataset", () => {
  it("leaves a database that has no legacy assets untouched", async () => {
    const before = { assets: await t.db.imagingAsset.count(), cases: await t.db.case.findMany({ select: { id: true, meshAssetId: true }, orderBy: { id: "asc" } }) };
    await runMigration();
    expect(await t.db.imagingAsset.count()).toBe(before.assets);
    expect(await t.db.case.findMany({ select: { id: true, meshAssetId: true }, orderBy: { id: "asc" } })).toEqual(before.cases);
  });

  it("repoints cases that use a removed dataset file, and removes those assets", async () => {
    const legacy = await t.db.imagingAsset.create({ data: { key: "mesh_cbc16c3244", kind: "mesh", src: "/meshes/mesh_cbc16c3244.glb", dataset: "old", license: "old", sourceUrl: "old" } });
    const crownCase = await t.db.case.findFirstOrThrow({ where: { type: "crown" } });
    const otherCase = await t.db.case.findFirstOrThrow({ where: { type: { not: "crown" } } });
    await t.db.case.updateMany({ where: { id: { in: [crownCase.id, otherCase.id] } }, data: { meshAssetId: legacy.id } });
    const caseCount = await t.db.case.count();

    await runMigration();

    expect(await t.db.imagingAsset.count({ where: { kind: "mesh", key: { not: { startsWith: "fixture-" } } } })).toBe(0);
    const keyOf = async (id: string) => (await t.db.case.findUniqueOrThrow({ where: { id }, include: { mesh: true } })).mesh?.key;
    expect(await keyOf(crownCase.id)).toBe("fixture-crown");
    expect(await keyOf(otherCase.id)).toBe("fixture-bridge");
    expect(await t.db.case.count()).toBe(caseCount);
    expect(await t.db.imagingAsset.count({ where: { key: "fixture-crown" } })).toBe(1);
  });

  it("creates the generated assets when a legacy database does not have them yet", async () => {
    await t.db.case.updateMany({ data: { meshAssetId: null } });
    await t.db.imagingAsset.deleteMany({ where: { kind: "mesh" } });
    const legacy = await t.db.imagingAsset.create({ data: { key: "mesh_f034ac23c4", kind: "mesh", src: "/meshes/mesh_f034ac23c4.glb", dataset: "old", license: "old", sourceUrl: "old" } });
    const c = await t.db.case.findFirstOrThrow({ where: { type: "crown" } });
    await t.db.case.update({ where: { id: c.id }, data: { meshAssetId: legacy.id } });
    await runMigration();
    expect((await t.db.imagingAsset.findMany({ where: { kind: "mesh" }, orderBy: { key: "asc" } })).map((a) => a.key)).toEqual(["fixture-bridge", "fixture-broken", "fixture-cube", "fixture-large", "fixture-crown"].sort());
    expect((await t.db.case.findUniqueOrThrow({ where: { id: c.id }, include: { mesh: true } })).mesh?.src).toBe("/meshes/fixture-crown.glb");
  });
});
