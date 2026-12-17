import { toGlb } from "./glb";
import type { Mesh } from "./geometry";
import { bridge, broken, crown, cube, large } from "./shapes";

/**
 * Synthetic scan meshes, generated in code from fixed seeds. No scan of any person is used anywhere in this app.
 * The same seed gives the same bytes, so tests can pin results and the seed can refer to them by key.
 */
export const FIXTURE_NAMES = ["crown", "bridge", "cube", "broken", "large"] as const;
export type FixtureName = (typeof FIXTURE_NAMES)[number];

export const FIXTURES: Record<FixtureName, { label: string; description: string; seed: number; build: (seed: number) => Mesh }> = {
  crown: { label: "Crown-like shape", description: "One closed crown-like solid with four low cusps.", seed: 1101, build: crown },
  bridge: { label: "Bridge-like shape", description: "Three units in a row joined by two connector bars: five closed shells.", seed: 2202, build: bridge },
  cube: { label: "Cube", description: "A 10 mm cube, 12 triangles.", seed: 3303, build: cube },
  broken: { label: "Deliberately broken mesh", description: "A crown with holes, flipped faces and degenerate triangles, for testing bad scans.", seed: 4404, build: broken },
  large: { label: "Large arch-like ring", description: "About 200,000 triangles, for performance checks.", seed: 5505, build: large },
};

export const fixtureKey = (n: FixtureName) => `fixture-${n}`;
export const fixtureSrc = (n: FixtureName) => `/meshes/fixture-${n}.glb`;
export const FIXTURE_DATASET = "Generated in code";
export const FIXTURE_LICENSE = "Original, no third-party material";
export const FIXTURE_SOURCE = "src/lib/mesh-fixtures";

export function fixtureFromKey(key: string): FixtureName | null {
  const name = key.replace(/^fixture-/, "").replace(/\.glb$/, "");
  return (FIXTURE_NAMES as readonly string[]).includes(name) && key.startsWith("fixture-") ? (name as FixtureName) : null;
}

export const fixtureMesh = (n: FixtureName, seed: number = FIXTURES[n].seed) => FIXTURES[n].build(seed);

const cache = new Map<FixtureName, Uint8Array>();
export function fixtureGlb(n: FixtureName): Uint8Array {
  let glb = cache.get(n);
  if (!glb) { glb = toGlb(fixtureMesh(n), `fixture-${n}`); cache.set(n, glb); }
  return glb;
}

/** Which demo mesh a case gets: crowns get the crown shape, every other appliance gets the multi-part shape. */
export const fixtureForIndication = (indication: string | null | undefined): FixtureName => (indication === "crown" ? "crown" : "bridge");
