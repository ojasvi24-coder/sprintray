import { triangleCount, type Mesh } from "./geometry";

export interface MeshReport {
  vertices: number;
  triangles: number;
  /** Triangles with a repeated vertex index or (nearly) zero area. They are left out of the checks below. */
  degenerate: number;
  /** Edges used by one triangle only: the rim of a hole. */
  boundaryEdges: number;
  /** Edges used by three or more triangles. */
  nonManifoldEdges: number;
  /** Shared edges whose two triangles run the same way, which means one of them is flipped. */
  inconsistentEdges: number;
  /** Disconnected pieces. */
  components: number;
  /** Signed volume in mm3. Negative when most faces point inward. */
  volume: number;
  watertight: boolean;
  bounds: { min: [number, number, number]; max: [number, number, number] };
}

const AREA_EPS = 1e-9;

export function analyze(m: Mesh): MeshReport {
  const p = m.positions, idx = m.indices, n = triangleCount(m);
  const min: [number, number, number] = [Infinity, Infinity, Infinity], max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[i + k]); max[k] = Math.max(max[k], p[i + k]); }

  let degenerate = 0, volume = 0;
  const edges = new Map<number, { count: number; forward: number }>();
  const V = p.length / 3; // edge key: low * V + high, exact as a number for any mesh under about 90 million vertices
  const parent = new Map<number, number>();
  const find = (a: number): number => { let r = a; while (parent.get(r) !== r) r = parent.get(r)!; parent.set(a, r); return r; };
  const union = (a: number, b: number) => { if (!parent.has(a)) parent.set(a, a); if (!parent.has(b)) parent.set(b, b); parent.set(find(a), find(b)); };

  for (let t = 0; t < n; t++) {
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2];
    const ux = p[b * 3] - p[a * 3], uy = p[b * 3 + 1] - p[a * 3 + 1], uz = p[b * 3 + 2] - p[a * 3 + 2];
    const vx = p[c * 3] - p[a * 3], vy = p[c * 3 + 1] - p[a * 3 + 1], vz = p[c * 3 + 2] - p[a * 3 + 2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (a === b || b === c || a === c || Math.hypot(cx, cy, cz) < AREA_EPS) { degenerate++; continue; }
    volume += (p[a * 3] * (p[b * 3 + 1] * p[c * 3 + 2] - p[b * 3 + 2] * p[c * 3 + 1]) - p[a * 3 + 1] * (p[b * 3] * p[c * 3 + 2] - p[b * 3 + 2] * p[c * 3]) + p[a * 3 + 2] * (p[b * 3] * p[c * 3 + 1] - p[b * 3 + 1] * p[c * 3])) / 6;
    for (const [s, e] of [[a, b], [b, c], [c, a]] as const) {
      const key = s < e ? s * V + e : e * V + s;
      const rec = edges.get(key) ?? { count: 0, forward: 0 };
      rec.count++; if (s < e) rec.forward++;
      edges.set(key, rec);
    }
    union(a, b); union(b, c);
  }

  let boundaryEdges = 0, nonManifoldEdges = 0, inconsistentEdges = 0;
  for (const { count, forward } of edges.values()) {
    if (count === 1) boundaryEdges++;
    else if (count > 2) nonManifoldEdges++;
    else if (forward !== 1) inconsistentEdges++; // two triangles, both running low-to-high or both high-to-low
  }
  const components = new Set([...parent.keys()].map(find)).size;
  return {
    vertices: p.length / 3, triangles: n, degenerate, boundaryEdges, nonManifoldEdges, inconsistentEdges, components, volume,
    watertight: boundaryEdges === 0 && nonManifoldEdges === 0 && inconsistentEdges === 0,
    bounds: { min, max },
  };
}
