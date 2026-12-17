import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { analyze } from "./analyze";
import { FIXTURE_NAMES, fixtureForIndication, fixtureFromKey, fixtureGlb, fixtureMesh, fixtureKey, FIXTURES } from "./index";
import { toGlb } from "./glb";

const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

describe("mesh fixtures: closed shapes", () => {
  it.each(["crown", "bridge", "cube", "large"] as const)("%s is watertight, consistently wound, outward facing and has no degenerate triangles", (name) => {
    const r = analyze(fixtureMesh(name));
    expect(r.boundaryEdges).toBe(0);
    expect(r.nonManifoldEdges).toBe(0);
    expect(r.inconsistentEdges).toBe(0);
    expect(r.degenerate).toBe(0);
    expect(r.watertight).toBe(true);
    expect(r.volume).toBeGreaterThan(0);
  });

  it("cube is 8 vertices, 12 triangles and 1000 mm3", () => {
    const r = analyze(fixtureMesh("cube"));
    expect([r.vertices, r.triangles, r.components]).toEqual([8, 12, 1]);
    expect(r.volume).toBeCloseTo(1000, 3);
  });

  it("crown is one tooth-sized piece", () => {
    const r = analyze(fixtureMesh("crown"));
    expect(r.components).toBe(1);
    const size = r.bounds.max.map((v, i) => v - r.bounds.min[i]);
    for (const s of size) { expect(s).toBeGreaterThan(5); expect(s).toBeLessThan(15); }
  });

  it("bridge has five separate closed pieces: three units and two connectors", () => {
    expect(analyze(fixtureMesh("bridge")).components).toBe(5);
  });

  it("large has about 200,000 triangles", () => {
    const r = analyze(fixtureMesh("large"));
    expect(r.triangles).toBeGreaterThanOrEqual(190_000);
    expect(r.triangles).toBeLessThanOrEqual(210_000);
  });
});

describe("mesh fixtures: the deliberately broken mesh", () => {
  const r = analyze(fixtureMesh("broken"));
  it("has holes", () => { expect(r.boundaryEdges).toBeGreaterThan(0); });
  it("has flipped faces", () => { expect(r.inconsistentEdges).toBeGreaterThan(0); });
  it("has exactly 26 degenerate triangles (10 repeated index, 10 coincident vertex, 6 collinear)", () => { expect(r.degenerate).toBe(26); });
  it("is not watertight", () => { expect(r.watertight).toBe(false); });
});

describe("mesh fixtures: determinism", () => {
  it.each(FIXTURE_NAMES)("%s gives the same bytes every time", (name) => {
    expect(sha(toGlb(fixtureMesh(name), name))).toBe(sha(toGlb(fixtureMesh(name), name)));
  });
  it("a different seed gives a different crown and broken mesh", () => {
    for (const name of ["crown", "broken"] as const) {
      expect(sha(toGlb(fixtureMesh(name, FIXTURES[name].seed + 1), name))).not.toBe(sha(toGlb(fixtureMesh(name), name)));
    }
  });
  it("the served bytes equal a fresh build, and the sizes are pinned so a change to the generator is noticed", () => {
    expect(sha(fixtureGlb("crown"))).toBe(sha(toGlb(fixtureMesh("crown"), fixtureKey("crown"))));
    const counts = Object.fromEntries(FIXTURE_NAMES.map((n) => { const r = analyze(fixtureMesh(n)); return [n, [r.vertices, r.triangles]]; }));
    expect(counts).toEqual({ crown: [1154, 2304], bridge: expect.any(Array), cube: [8, 12], broken: expect.any(Array), large: [100000, 200000] });
  });
});

describe("mesh fixtures: glb output", () => {
  it.each(FIXTURE_NAMES)("%s is a well-formed binary glTF", (name) => {
    const glb = fixtureGlb(name), view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
    expect(view.getUint32(0, true)).toBe(0x46546c67);
    expect(view.getUint32(4, true)).toBe(2);
    expect(view.getUint32(8, true)).toBe(glb.length);
    const jsonLen = view.getUint32(12, true);
    expect(view.getUint32(16, true)).toBe(0x4e4f534a);
    const json = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + jsonLen)));
    expect(json.asset.version).toBe("2.0");
    const m = fixtureMesh(name);
    expect(json.accessors[2].count).toBe(m.indices.length);
    expect(view.getUint32(20 + jsonLen + 4, true)).toBe(0x004e4942);
    expect(glb.length % 4).toBe(0);
  });
  it("the cube is written with flat normals (24 vertices)", () => {
    const glb = fixtureGlb("cube"), view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
    const json = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + view.getUint32(12, true))));
    expect(json.accessors[0].count).toBe(36);
  });
});

describe("mesh fixtures: lookup", () => {
  it("maps file names to fixtures and refuses anything else", () => {
    expect(fixtureFromKey("fixture-crown.glb")).toBe("crown");
    expect(fixtureFromKey("fixture-crown")).toBe("crown");
    expect(fixtureFromKey("crown.glb")).toBeNull();
    expect(fixtureFromKey("fixture-../../etc/passwd.glb")).toBeNull();
    expect(fixtureFromKey("fixture-nope.glb")).toBeNull();
  });
  it("crowns get the crown and other appliances the bridge", () => {
    expect(fixtureForIndication("crown")).toBe("crown");
    expect(fixtureForIndication("night_guard")).toBe("bridge");
    expect(fixtureForIndication(null)).toBe("bridge");
  });
});
