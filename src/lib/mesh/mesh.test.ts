import { describe, expect, it } from "vitest";
import { parsePly, parseStl, MeshParseError } from "./parse";
import { plateFit, printPrep } from "./printPrep";

/** Closed box as a binary STL, `w` x `d` x `h` mm, 12 triangles with outward winding. */
function boxStl(w: number, d: number, h: number, flip = false): Uint8Array {
  const v = [[0, 0, 0], [w, 0, 0], [w, d, 0], [0, d, 0], [0, 0, h], [w, 0, h], [w, d, h], [0, d, h]];
  let f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  if (flip) f = f.map(([a, b, c]) => [a, c, b]);
  const b = new Uint8Array(84 + f.length * 50), dv = new DataView(b.buffer);
  dv.setUint32(80, f.length, true);
  f.forEach((tri, i) => tri.forEach((vi, k) => v[vi].forEach((c, j) => dv.setFloat32(84 + i * 50 + 12 + k * 12 + j * 4, c, true))));
  return b;
}
const enc = (s: string) => new TextEncoder().encode(s);

describe("STL and PLY reading", () => {
  it("welds the 36 corners of a box into 8 vertices", () => {
    const m = parseStl(boxStl(10, 10, 10));
    expect(m.positions.length / 3).toBe(8);
    expect(m.indices.length / 3).toBe(12);
  });
  it("reads an ASCII STL", () => {
    const s = "solid t\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid t\n";
    expect(parseStl(enc(s)).indices.length).toBe(3);
  });
  it("reads an ASCII PLY with a quad face", () => {
    const ply = "ply\nformat ascii 1.0\nelement vertex 4\nproperty float x\nproperty float y\nproperty float z\nelement face 1\nproperty list uchar int vertex_indices\nend_header\n0 0 0\n1 0 0\n1 1 0\n0 1 0\n4 0 1 2 3\n";
    expect(parsePly(enc(ply)).indices.length / 3).toBe(2);
  });
  it("reads a binary little-endian PLY", () => {
    const head = "ply\nformat binary_little_endian 1.0\nelement vertex 3\nproperty float x\nproperty float y\nproperty float z\nelement face 1\nproperty list uchar int vertex_indices\nend_header\n";
    const h = enc(head), body = new Uint8Array(3 * 12 + 1 + 12), dv = new DataView(body.buffer);
    [[0, 0, 0], [5, 0, 0], [0, 5, 0]].forEach((p, i) => p.forEach((c, j) => dv.setFloat32(i * 12 + j * 4, c, true)));
    dv.setUint8(36, 3); [0, 1, 2].forEach((id, k) => dv.setInt32(37 + k * 4, id, true));
    const all = new Uint8Array(h.length + body.length); all.set(h); all.set(body, h.length);
    const m = parsePly(all);
    expect(Array.from(m.indices)).toEqual([0, 1, 2]);
    expect(m.positions[3]).toBe(5);
  });
  it("rejects a PLY whose faces point at missing vertices", () => {
    const ply = "ply\nformat ascii 1.0\nelement vertex 3\nproperty float x\nproperty float y\nproperty float z\nelement face 1\nproperty list uchar int vertex_indices\nend_header\n0 0 0\n1 0 0\n0 1 0\n3 0 1 9\n";
    expect(() => parsePly(enc(ply))).toThrow(MeshParseError);
  });
});

describe("print preparation", () => {
  it("measures a 20 x 10 x 5 mm box exactly", () => {
    const p = printPrep(parseStl(boxStl(20, 10, 5)));
    expect(p.sizeMm.map((v) => Math.round(v * 1000) / 1000)).toEqual([20, 10, 5]);
    expect(p.volumeMl).toBeCloseTo(1.0, 5); // 1000 mm3
    expect(p.report.watertight).toBe(true);
    expect(p.fitsPlate).toBe(true);
    expect(p.upAxis).toBe("z"); // lowest print height is 5 mm, so it lies flat
    expect(p.layers).toBe(100); // 5 mm / 0.05 mm
    expect(p.findings[0].level).toBe("ok");
    expect(p.resinMl).toBeCloseTo(1.15, 5);
  });
  it("flags inward-facing normals and holes", () => {
    const flipped = printPrep(parseStl(boxStl(10, 10, 10, true)));
    expect(flipped.findings.some((f) => f.level === "error" && /inward|flip/i.test(f.text))).toBe(true);
    const bytes = boxStl(10, 10, 10), dv = new DataView(bytes.buffer);
    dv.setUint32(80, 11, true); // drop the last triangle: a hole
    const holed = printPrep(parseStl(bytes.subarray(0, 84 + 11 * 50)));
    expect(holed.report.watertight).toBe(false);
    expect(holed.findings.some((f) => f.level === "error" && /holes/.test(f.text))).toBe(true);
  });
  it("says when a part is too big for the plate in every orientation", () => {
    expect(plateFit([200, 150, 100])).toBeNull();
    expect(plateFit([100, 60, 70])).not.toBeNull();
    const big = printPrep(parseStl(boxStl(300, 200, 100)));
    expect(big.fitsPlate).toBe(false);
    expect(big.findings.some((f) => /does not fit/.test(f.text))).toBe(true);
  });
  it("warns about unit mix-ups", () => {
    expect(printPrep(parseStl(boxStl(0.5, 0.5, 0.5))).findings.some((f) => /meters or inches/.test(f.text))).toBe(true);
  });
});
