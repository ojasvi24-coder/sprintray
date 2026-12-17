import { box, loopSurface, merge, poleSurface, translate, triangleCount, type Mesh, type Vec3 } from "./geometry";
import { rng } from "./rng";

interface CrownOptions { rings: number; segs: number; scale?: number }

/** A crown-like solid: rounded at the margin, widest near the middle, with four low cusps on top. */
function crownShape(seed: number, { rings, segs, scale = 1 }: CrownOptions): Mesh {
  const r = rng(seed);
  const ax = (5.2 + r() * 0.8) * scale, ay = (4.6 + r() * 0.8) * scale, height = (6.5 + r() * 1) * scale;
  const phase = r() * Math.PI * 2, cusp = (0.5 + r() * 0.4) * scale, wobble = 0.03 + r() * 0.03;
  return poleSurface(rings, segs, [0, 0, 0], [0, 0, height], (v, th) => {
    const w = Math.pow(Math.sin(Math.PI * v), 0.45) * (1 - 0.25 * v * v) * (1 + wobble * Math.cos(3 * th + phase));
    const z = height * v + cusp * v ** 3 * (Math.cos(2 * th + phase) + 0.5 * Math.cos(4 * th));
    return [ax * w * Math.cos(th), ay * w * Math.sin(th), z];
  });
}

export function crown(seed: number): Mesh {
  return crownShape(seed, { rings: 24, segs: 48 });
}

/** Three units in a row (two abutment crowns and a smaller pontic) with a connector bar on each side. Five separate closed shells. */
export function bridge(seed: number): Mesh {
  const gap = 9;
  const parts = [
    translate(crownShape(seed, { rings: 20, segs: 40 }), [-gap, 0, 0]),
    translate(crownShape(seed + 1, { rings: 20, segs: 40, scale: 0.85 }), [0, 0, 0]),
    translate(crownShape(seed + 2, { rings: 20, segs: 40 }), [gap, 0, 0]),
    box([gap, 2.4, 2], [-gap / 2, 0, 2.2]),
    box([gap, 2.4, 2], [gap / 2, 0, 2.2]),
  ];
  return merge(parts);
}

/** A 10 mm cube: 8 vertices, 12 triangles, faceted shading. The smallest valid closed mesh in the set. */
export function cube(): Mesh {
  return box([10, 10, 10]);
}

/**
 * A crown with deliberate faults, for testing how code copes with bad scans:
 * holes (missing triangles), flipped faces, and 26 degenerate triangles of three kinds.
 */
export function broken(seed: number): Mesh {
  const r = rng(seed);
  const base = crownShape(seed, { rings: 20, segs: 36 });
  const n = triangleCount(base);
  const indices = Array.from(base.indices);
  const positions = Array.from(base.positions);
  const pick = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo));
  const skipFan = 2 * 36; // leave the pole fans alone so the holes sit on the body

  // Flipped faces: a patch of 8 neighbouring triangles plus 14 scattered ones.
  const start = pick(skipFan, n - 8);
  const flip = new Set<number>(Array.from({ length: 8 }, (_, k) => start + k));
  while (flip.size < 22) flip.add(pick(skipFan, n));
  for (const t of flip) { const b = indices[t * 3 + 1]; indices[t * 3 + 1] = indices[t * 3 + 2]; indices[t * 3 + 2] = b; }

  // Holes: five runs of four consecutive triangles removed, away from the flipped patch.
  const drop = new Set<number>();
  while (drop.size < 20) {
    const s = pick(skipFan, n - 4);
    if ([0, 1, 2, 3].some((k) => flip.has(s + k))) continue;
    for (let k = 0; k < 4 && drop.size < 20; k++) drop.add(s + k);
  }
  const kept: number[] = [];
  for (let t = 0; t < n; t++) if (!drop.has(t)) kept.push(indices[t * 3], indices[t * 3 + 1], indices[t * 3 + 2]);

  const vertices = positions.length / 3;
  const randomVertex = () => pick(0, vertices);
  // Degenerate kind 1: repeated index (a, a, b).
  for (let k = 0; k < 10; k++) { const a = randomVertex(); kept.push(a, a, randomVertex()); }
  // Degenerate kind 2: a vertex duplicated at the same coordinates (a, a', c), zero area.
  for (let k = 0; k < 10; k++) {
    const a = randomVertex(), c = randomVertex();
    const copy = positions.length / 3;
    positions.push(positions[a * 3], positions[a * 3 + 1], positions[a * 3 + 2]);
    kept.push(a, copy, c);
  }
  // Degenerate kind 3: three collinear points (exact in float32) just beside the crown, so they do not stretch its bounds.
  for (let k = 0; k < 6; k++) {
    const first = positions.length / 3;
    for (let j = 0; j < 3; j++) positions.push(-2 + k * 0.5 + j * 0.125, 0.5, 3);
    kept.push(first, first + 1, first + 2);
  }
  return { positions: Float32Array.from(positions), indices: Uint32Array.from(kept), smooth: true };
}

/**
 * A closed dental-arch-like ring of 200,000 triangles (400 x 250 grid), with fourteen tooth-sized bumps
 * and a little seeded unevenness. For performance and memory checks.
 */
export function large(seed: number): Mesh {
  const r = rng(seed);
  const harmonics = Array.from({ length: 3 }, (_, k) => ({ freq: 2 + k * 3, amp: 0.25 / (k + 1), phase: r() * Math.PI * 2 }));
  const a = 28, b = 22;
  return loopSurface(400, 250, (u, v): Vec3 => {
    const phi = u * Math.PI * 2, psi = v * Math.PI * 2;
    const bump = 0.6 * (1 + Math.cos(14 * phi)) + harmonics.reduce((s, h) => s + h.amp * Math.cos(h.freq * phi + h.phase), 0);
    const rt = 3.6 + bump;
    // outward normal of the ellipse in the plane
    const nx = Math.cos(phi) / a, ny = Math.sin(phi) / b, nl = Math.hypot(nx, ny);
    return [a * Math.cos(phi) + rt * Math.cos(psi) * (nx / nl), b * Math.sin(phi) + rt * Math.cos(psi) * (ny / nl), rt * Math.sin(psi) * 0.8];
  });
}
