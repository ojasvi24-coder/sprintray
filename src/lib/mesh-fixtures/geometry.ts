/** Indexed triangle mesh. Units are millimetres. Counter-clockwise triangles face outward. */
export interface Mesh {
  positions: Float32Array; // x, y, z per vertex
  indices: Uint32Array; // three per triangle
  /** false: write faceted normals (a cube). true: smooth, area-weighted vertex normals. */
  smooth: boolean;
}

export type Vec3 = [number, number, number];

export const triangleCount = (m: Mesh) => m.indices.length / 3;
export const vertexCount = (m: Mesh) => m.positions.length / 3;

/**
 * Closed surface with two pole vertices and `rings` rings of `segs` vertices between them.
 * `point(v, theta)` gives the ring vertex for v in (0, 1) and theta in [0, 2 pi).
 */
export function poleSurface(rings: number, segs: number, bottom: Vec3, top: Vec3, point: (v: number, theta: number) => Vec3, smooth = true): Mesh {
  const positions = new Float32Array((2 + rings * segs) * 3);
  positions.set(bottom, 0);
  positions.set(top, 3);
  const ring = (r: number, s: number) => 2 + r * segs + (s % segs);
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) positions.set(point((r + 1) / (rings + 1), (s / segs) * Math.PI * 2), ring(r, s) * 3);
  }
  const tris: number[] = [];
  for (let s = 0; s < segs; s++) {
    tris.push(0, ring(0, s + 1), ring(0, s));
    tris.push(1, ring(rings - 1, s), ring(rings - 1, s + 1));
  }
  for (let r = 0; r < rings - 1; r++) {
    for (let s = 0; s < segs; s++) {
      tris.push(ring(r, s), ring(r, s + 1), ring(r + 1, s + 1));
      tris.push(ring(r, s), ring(r + 1, s + 1), ring(r + 1, s));
    }
  }
  return { positions, indices: Uint32Array.from(tris), smooth };
}

/** Closed torus-like surface: u runs around the loop, v around the tube. Triangles = 2 * U * V. */
export function loopSurface(U: number, V: number, point: (u: number, v: number) => Vec3, smooth = true): Mesh {
  const positions = new Float32Array(U * V * 3);
  const at = (i: number, j: number) => (i % U) * V + (j % V);
  for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) positions.set(point(i / U, j / V), at(i, j) * 3);
  const tris: number[] = [];
  for (let i = 0; i < U; i++) {
    for (let j = 0; j < V; j++) {
      tris.push(at(i, j), at(i + 1, j), at(i + 1, j + 1));
      tris.push(at(i, j), at(i + 1, j + 1), at(i, j + 1));
    }
  }
  return { positions, indices: Uint32Array.from(tris), smooth };
}

/** Axis-aligned box centred at `c`. 8 shared vertices, 12 triangles. */
export function box(size: Vec3, c: Vec3 = [0, 0, 0], smooth = false): Mesh {
  const [sx, sy, sz] = size.map((n) => n / 2);
  const positions = new Float32Array([
    -sx, -sy, -sz, sx, -sy, -sz, sx, sy, -sz, -sx, sy, -sz,
    -sx, -sy, sz, sx, -sy, sz, sx, sy, sz, -sx, sy, sz,
  ]);
  for (let i = 0; i < 8; i++) { positions[i * 3] += c[0]; positions[i * 3 + 1] += c[1]; positions[i * 3 + 2] += c[2]; }
  const indices = Uint32Array.from([
    0, 3, 2, 0, 2, 1, // -z
    4, 5, 6, 4, 6, 7, // +z
    0, 1, 5, 0, 5, 4, // -y
    2, 3, 7, 2, 7, 6, // +y
    1, 2, 6, 1, 6, 5, // +x
    0, 4, 7, 0, 7, 3, // -x
  ]);
  return { positions, indices, smooth };
}

/** Joins separate shells into one mesh. They are not welded, so each stays its own closed component. */
export function merge(parts: Mesh[], smooth = true): Mesh {
  const vCount = parts.reduce((n, p) => n + p.positions.length, 0);
  const iCount = parts.reduce((n, p) => n + p.indices.length, 0);
  const positions = new Float32Array(vCount), indices = new Uint32Array(iCount);
  let vo = 0, io = 0;
  for (const p of parts) {
    positions.set(p.positions, vo * 3);
    for (let k = 0; k < p.indices.length; k++) indices[io + k] = p.indices[k] + vo;
    vo += p.positions.length / 3; io += p.indices.length;
  }
  return { positions, indices, smooth };
}

export function translate(m: Mesh, d: Vec3): Mesh {
  const positions = m.positions.slice();
  for (let i = 0; i < positions.length; i += 3) { positions[i] += d[0]; positions[i + 1] += d[1]; positions[i + 2] += d[2]; }
  return { ...m, positions };
}
