-- Databases seeded before the scan meshes were generated in code hold ImagingAsset rows that point at deleted
-- dataset files (/meshes/mesh_<hash>.glb), so the case page request returns 404. This repoints them at the generated
-- meshes. Crown cases get the crown shape, every other case the bridge shape, as in the seed. A database with no such
-- rows (a fresh one, or one seeded after the change) is left alone, so the seed does not meet duplicate keys.

INSERT INTO "ImagingAsset" ("id", "key", "kind", "src", "dataset", "license", "sourceUrl")
SELECT 'fixture_' || v.name, 'fixture-' || v.name, 'mesh', '/meshes/fixture-' || v.name || '.glb', 'Generated in code', 'Original, no third-party material', 'src/lib/mesh-fixtures'
FROM (VALUES ('crown'), ('bridge'), ('cube'), ('broken'), ('large')) AS v(name)
WHERE EXISTS (SELECT 1 FROM "ImagingAsset" WHERE "kind" = 'mesh' AND "key" NOT LIKE 'fixture-%')
ON CONFLICT ("key") DO NOTHING;

UPDATE "Case"
SET "meshAssetId" = (SELECT "id" FROM "ImagingAsset" WHERE "key" = CASE WHEN "Case"."type" = 'crown' THEN 'fixture-crown' ELSE 'fixture-bridge' END)
WHERE "meshAssetId" IN (SELECT "id" FROM "ImagingAsset" WHERE "kind" = 'mesh' AND "key" NOT LIKE 'fixture-%');

DELETE FROM "ImagingAsset" WHERE "kind" = 'mesh' AND "key" NOT LIKE 'fixture-%';
