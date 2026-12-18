import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { assertCan } from "@/lib/permissions";
import { checkScan, type ScanFormat } from "@/lib/scan-format";
import { audit, created, type Actor } from "./audit";
import { getDb } from "./db";
import { id as idSchema, parse, ValidationError } from "./validate";

// Local-disk storage for uploaded scans. The directory is outside the web root and never served directly:
// files leave only through readScan, which checks the session and the case.
const root = () => path.resolve(process.env.STORAGE_DIR ?? path.join(process.cwd(), "storage"), "scans");
const fileFor = (assetId: string) => path.join(root(), assetId);
const CONTENT_TYPE: Record<ScanFormat, string> = { stl: "model/stl", ply: "application/x-ply" };

export const uploadedFormat = (key: string): ScanFormat | null => (key.endsWith(".stl") ? "stl" : key.endsWith(".ply") ? "ply" : null);

/** Stores an uploaded scan and attaches it to the case. A new upload replaces the case's current scan; the old file is kept. */
export async function attachScan(actor: Actor, caseId: string, bytes: Uint8Array, originalName: string) {
  assertCan(actor.role, "case.advance");
  const db = getDb();
  const c = await db.case.findUnique({ where: { id: parse(idSchema, caseId) }, select: { id: true, meshAssetId: true } });
  if (!c) throw new ValidationError("Case not found");
  const check = checkScan(bytes);
  if (!check.ok) throw new ValidationError(check.error);

  const assetId = `u${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`.padEnd(20, "0");
  await mkdir(root(), { recursive: true });
  await writeFile(fileFor(assetId), bytes, { flag: "wx" });
  const safeName = originalName.replace(/[^\w.\- ]+/g, "_").slice(0, 80) || `scan.${check.format}`;
  const asset = await db.imagingAsset.create({
    data: { id: assetId, key: `upload-${assetId}.${check.format}`, kind: "mesh", src: `/api/v1/scans/${assetId}`, dataset: "Uploaded scan", license: "Uploaded by the practice", sourceUrl: safeName },
  });
  await db.case.update({ where: { id: c.id }, data: { meshAssetId: asset.id } });
  await audit(db, actor, "scan.upload", "case", c.id, `${check.format} ${bytes.length} bytes`, created({ asset: asset.id, name: safeName, bytes: bytes.length, triangles: check.triangles }));
  return { assetId: asset.id, format: check.format, src: asset.src };
}

/** Returns the bytes of an uploaded scan, only for a signed-in role that may read cases. */
export async function readScan(actor: Actor, assetId: string) {
  assertCan(actor.role, "case.read");
  const db = getDb();
  const asset = await db.imagingAsset.findUnique({ where: { id: parse(idSchema, assetId) } });
  const format = asset ? uploadedFormat(asset.key) : null;
  if (!asset || !format) return null;
  const bytes = await readFile(fileFor(asset.id)).catch(() => null);
  if (!bytes) return null;
  await audit(db, actor, "read", "scan", asset.id);
  return { bytes, contentType: CONTENT_TYPE[format] };
}
