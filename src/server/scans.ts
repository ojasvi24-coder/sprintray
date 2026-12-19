import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { assertCan } from "@/lib/permissions";
import { MeshParseError, parseScan } from "@/lib/mesh/parse";
import { printPrep, type PrintPrep } from "@/lib/mesh/printPrep";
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

const prepCache = new Map<string, PrintPrep | { error: string }>(); // uploaded files never change, so a result is good for the life of the process

/** Measures an uploaded scan for printing. Null when the case has no uploaded scan (generated samples are not measured). */
export async function getPrintPrep(actor: Actor, assetId: string, key: string): Promise<PrintPrep | { error: string } | null> {
  assertCan(actor.role, "case.read");
  const format = uploadedFormat(key);
  if (!format) return null;
  const hit = prepCache.get(assetId);
  if (hit) return hit;
  const file = await readScan(actor, assetId);
  if (!file) return { error: "The scan file is missing from storage." };
  let out: PrintPrep | { error: string };
  try { out = printPrep(parseScan(new Uint8Array(file.bytes), format)); }
  catch (e) { out = { error: e instanceof MeshParseError ? e.message : "The scan could not be measured." }; }
  prepCache.set(assetId, out);
  return out;
}
