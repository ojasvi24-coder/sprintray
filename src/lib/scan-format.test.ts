import { describe, expect, it } from "vitest";
import { checkScan, MAX_SCAN_BYTES } from "./scan-format";

function binaryStl(triangles: number, extra = 0) {
  const b = new Uint8Array(84 + triangles * 50 + extra);
  new DataView(b.buffer).setUint32(80, triangles, true);
  return b;
}
const enc = (s: string) => new TextEncoder().encode(s);

describe("checkScan", () => {
  it("accepts a binary STL whose size matches its triangle count", () => {
    expect(checkScan(binaryStl(12))).toEqual({ ok: true, format: "stl", triangles: 12 });
  });
  it("rejects a truncated or padded binary STL", () => {
    expect(checkScan(binaryStl(12, 3)).ok).toBe(false);
    expect(checkScan(binaryStl(12).subarray(0, 300)).ok).toBe(false);
  });
  it("accepts an ASCII STL", () => {
    const s = "solid t\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid t\n";
    expect(checkScan(enc(s))).toEqual({ ok: true, format: "stl", triangles: 1 });
  });
  it("rejects an ASCII STL with no facets", () => {
    expect(checkScan(enc("solid empty\nendsolid empty\n")).ok).toBe(false);
  });
  it("accepts ASCII and binary PLY headers", () => {
    const h = (f: string) => `ply\nformat ${f} 1.0\nelement vertex 3\nproperty float x\nproperty float y\nproperty float z\nelement face 1\nproperty list uchar int vertex_indices\nend_header\n`;
    expect(checkScan(enc(h("ascii") + "0 0 0\n1 0 0\n0 1 0\n3 0 1 2\n"))).toMatchObject({ ok: true, format: "ply" });
    expect(checkScan(enc(h("binary_little_endian")))).toMatchObject({ ok: true, format: "ply" });
  });
  it("rejects a PLY with no vertices or an unknown format", () => {
    expect(checkScan(enc("ply\nformat ascii 1.0\nelement face 1\nend_header\n")).ok).toBe(false);
    expect(checkScan(enc("ply\nformat weird 1.0\nelement vertex 1\nend_header\n")).ok).toBe(false);
  });
  it("rejects other files whatever their name says", () => {
    expect(checkScan(enc("<html></html>")).ok).toBe(false);
    expect(checkScan(new Uint8Array(0))).toEqual({ ok: false, error: "The file is empty." });
    expect(checkScan({ length: MAX_SCAN_BYTES + 1 } as unknown as Uint8Array).ok).toBe(false);
  });
});
