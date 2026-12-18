// Checks an uploaded scan file by its bytes, not by its name or the type the browser claims.
// Supported: STL (binary and ASCII) and PLY (ASCII and binary). Everything else is refused with a plain reason.

export const MAX_SCAN_BYTES = 150 * 1024 * 1024;
export type ScanFormat = "stl" | "ply";
export type ScanCheck = { ok: true; format: ScanFormat; triangles: number | null } | { ok: false; error: string };

const text = (b: Uint8Array, from: number, to: number) => new TextDecoder("latin1").decode(b.subarray(from, Math.min(to, b.length)));

/** Binary STL is 80 header bytes, a uint32 triangle count, then 50 bytes per triangle. */
function binaryStlTriangles(b: Uint8Array): number | null {
  if (b.length < 84) return null;
  const n = new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(80, true);
  return n > 0 && 84 + n * 50 === b.length ? n : null;
}

export function checkScan(bytes: Uint8Array): ScanCheck {
  if (bytes.length === 0) return { ok: false, error: "The file is empty." };
  if (bytes.length > MAX_SCAN_BYTES) return { ok: false, error: `The file is larger than ${MAX_SCAN_BYTES / 1024 / 1024} MB.` };

  const bin = binaryStlTriangles(bytes);
  if (bin) return { ok: true, format: "stl", triangles: bin };

  const head = text(bytes, 0, 2048);
  if (/^ply\r?\n/.test(head)) {
    if (!/\nformat (ascii|binary_little_endian|binary_big_endian) 1\.0/.test(head)) return { ok: false, error: "The PLY header does not declare a supported format." };
    if (!/\nend_header\r?\n/.test(head + "\n") && !/end_header/.test(text(bytes, 0, 65536))) return { ok: false, error: "The PLY header is incomplete." };
    if (!/element vertex \d+/.test(text(bytes, 0, 65536))) return { ok: false, error: "The PLY file has no vertices." };
    return { ok: true, format: "ply", triangles: null };
  }
  if (/^\s*solid\b/i.test(head)) {
    const body = text(bytes, 0, Math.min(bytes.length, 4_000_000));
    const facets = (body.match(/\bfacet\s+normal\b/g) ?? []).length;
    if (facets > 0 && /\bendsolid\b/i.test(text(bytes, Math.max(0, bytes.length - 512), bytes.length))) return { ok: true, format: "stl", triangles: bytes.length <= 4_000_000 ? facets : null };
    return { ok: false, error: "The ASCII STL file has no complete facets." };
  }
  return { ok: false, error: "This is not an STL or PLY file, or the file is damaged. Binary STL files must be exactly the size their triangle count implies." };
}
