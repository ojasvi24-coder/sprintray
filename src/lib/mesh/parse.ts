import type { Mesh } from "@/lib/mesh-fixtures/geometry";

// Reads STL and PLY into an indexed triangle mesh. STL stores every triangle's corners separately, so shared
// corners are welded with a spatial hash: corners closer than WELD_MM become one vertex. Welding is what lets
// the analyzer see edges shared between triangles, which is how holes and flipped faces are found.

export const WELD_MM = 1e-4;
export const MAX_TRIANGLES = 3_000_000;

export class MeshParseError extends Error {}

/** Collects triangle corners and returns an indexed mesh with duplicate corners merged. */
function weld(soup: Float32Array): Mesh {
  const n = soup.length / 3;
  const cell = (v: number) => Math.round(v / WELD_MM);
  const seen = new Map<string, number>();
  const positions: number[] = [];
  const indices = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const x = soup[i * 3], y = soup[i * 3 + 1], z = soup[i * 3 + 2];
    const key = `${cell(x)},${cell(y)},${cell(z)}`;
    let id = seen.get(key);
    if (id === undefined) { id = positions.length / 3; seen.set(key, id); positions.push(x, y, z); }
    indices[i] = id;
  }
  return { positions: Float32Array.from(positions), indices, smooth: false };
}

export function parseStl(bytes: Uint8Array): Mesh {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length >= 84) {
    const tris = view.getUint32(80, true);
    if (tris > 0 && 84 + tris * 50 === bytes.length) {
      if (tris > MAX_TRIANGLES) throw new MeshParseError(`The scan has ${tris.toLocaleString("en-US")} triangles; the limit is ${MAX_TRIANGLES.toLocaleString("en-US")}.`);
      const soup = new Float32Array(tris * 9);
      for (let t = 0; t < tris; t++) {
        const o = 84 + t * 50 + 12; // skip the stored normal, it is recomputed from the corners when needed
        for (let k = 0; k < 9; k++) soup[t * 9 + k] = view.getFloat32(o + k * 4, true);
      }
      return weld(soup);
    }
  }
  const text = new TextDecoder("latin1").decode(bytes);
  const nums: number[] = [];
  const re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g;
  for (let m = re.exec(text); m; m = re.exec(text)) nums.push(Number(m[1]), Number(m[2]), Number(m[3]));
  if (nums.length === 0 || nums.length % 9 !== 0 || nums.some((v) => !Number.isFinite(v))) throw new MeshParseError("The STL file could not be read.");
  if (nums.length / 9 > MAX_TRIANGLES) throw new MeshParseError("The scan has too many triangles.");
  return weld(Float32Array.from(nums));
}

const PLY_TYPES: Record<string, { size: number; read: (v: DataView, o: number, le: boolean) => number }> = {
  char: { size: 1, read: (v, o) => v.getInt8(o) }, uchar: { size: 1, read: (v, o) => v.getUint8(o) },
  int8: { size: 1, read: (v, o) => v.getInt8(o) }, uint8: { size: 1, read: (v, o) => v.getUint8(o) },
  short: { size: 2, read: (v, o, le) => v.getInt16(o, le) }, ushort: { size: 2, read: (v, o, le) => v.getUint16(o, le) },
  int16: { size: 2, read: (v, o, le) => v.getInt16(o, le) }, uint16: { size: 2, read: (v, o, le) => v.getUint16(o, le) },
  int: { size: 4, read: (v, o, le) => v.getInt32(o, le) }, uint: { size: 4, read: (v, o, le) => v.getUint32(o, le) },
  int32: { size: 4, read: (v, o, le) => v.getInt32(o, le) }, uint32: { size: 4, read: (v, o, le) => v.getUint32(o, le) },
  float: { size: 4, read: (v, o, le) => v.getFloat32(o, le) }, float32: { size: 4, read: (v, o, le) => v.getFloat32(o, le) },
  double: { size: 8, read: (v, o, le) => v.getFloat64(o, le) }, float64: { size: 8, read: (v, o, le) => v.getFloat64(o, le) },
};

interface PlyElement { name: string; count: number; props: { name: string; type: string; list?: { count: string; item: string } }[] }

export function parsePly(bytes: Uint8Array): Mesh {
  const headEnd = new TextDecoder("latin1").decode(bytes.subarray(0, Math.min(bytes.length, 65536))).indexOf("end_header");
  if (headEnd < 0) throw new MeshParseError("The PLY header is incomplete.");
  let bodyStart = headEnd + "end_header".length;
  if (bytes[bodyStart] === 13) bodyStart++;
  if (bytes[bodyStart] === 10) bodyStart++;
  const header = new TextDecoder("latin1").decode(bytes.subarray(0, headEnd)).split(/\r?\n/);
  const format = header.find((l) => l.startsWith("format "))?.split(/\s+/)[1];
  if (format !== "ascii" && format !== "binary_little_endian" && format !== "binary_big_endian") throw new MeshParseError("The PLY format is not supported.");
  const elements: PlyElement[] = [];
  for (const line of header) {
    const w = line.trim().split(/\s+/);
    if (w[0] === "element") elements.push({ name: w[1], count: Number(w[2]), props: [] });
    else if (w[0] === "property" && elements.length) {
      const el = elements[elements.length - 1];
      if (w[1] === "list") el.props.push({ name: w[4], type: w[3], list: { count: w[2], item: w[3] } });
      else el.props.push({ name: w[2], type: w[1] });
    }
  }
  const vertexEl = elements.find((e) => e.name === "vertex"), faceEl = elements.find((e) => e.name === "face");
  if (!vertexEl || !faceEl || !vertexEl.count) throw new MeshParseError("The PLY file has no vertices or faces.");
  if (faceEl.count > MAX_TRIANGLES) throw new MeshParseError("The scan has too many triangles.");
  const xi = vertexEl.props.findIndex((p) => p.name === "x"), yi = vertexEl.props.findIndex((p) => p.name === "y"), zi = vertexEl.props.findIndex((p) => p.name === "z");
  if (xi < 0 || yi < 0 || zi < 0) throw new MeshParseError("The PLY vertices have no x, y, z.");

  const pos = new Float32Array(vertexEl.count * 3);
  const tris: number[] = [];
  const pushFace = (ids: number[]) => { for (let k = 1; k + 1 < ids.length; k++) tris.push(ids[0], ids[k], ids[k + 1]); }; // fan: handles quads

  if (format === "ascii") {
    const lines = new TextDecoder("latin1").decode(bytes.subarray(bodyStart)).split(/\r?\n/).filter((l) => l.trim());
    let li = 0;
    for (const el of elements) {
      for (let i = 0; i < el.count; i++, li++) {
        const w = (lines[li] ?? "").trim().split(/\s+/).map(Number);
        if (el === vertexEl) { pos[i * 3] = w[xi]; pos[i * 3 + 1] = w[yi]; pos[i * 3 + 2] = w[zi]; }
        else if (el === faceEl) pushFace(w.slice(1, 1 + w[0]));
      }
    }
  } else {
    const le = format === "binary_little_endian";
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let o = bodyStart;
    for (const el of elements) {
      for (let i = 0; i < el.count; i++) {
        const vals: number[] = [];
        for (const p of el.props) {
          if (p.list) {
            const ct = PLY_TYPES[p.list.count], it = PLY_TYPES[p.list.item];
            if (!ct || !it) throw new MeshParseError("The PLY file uses an unsupported type.");
            const c = ct.read(view, o, le); o += ct.size;
            const ids: number[] = [];
            for (let k = 0; k < c; k++) { ids.push(it.read(view, o, le)); o += it.size; }
            if (el === faceEl && p.name.startsWith("vertex_ind")) pushFace(ids);
          } else {
            const t = PLY_TYPES[p.type];
            if (!t) throw new MeshParseError("The PLY file uses an unsupported type.");
            if (o + t.size > bytes.length) throw new MeshParseError("The PLY file ends early.");
            vals.push(t.read(view, o, le)); o += t.size;
          }
        }
        if (el === vertexEl) { pos[i * 3] = vals[xi]; pos[i * 3 + 1] = vals[yi]; pos[i * 3 + 2] = vals[zi]; }
      }
    }
  }
  if (tris.length === 0) throw new MeshParseError("The PLY file has no faces.");
  const bad = tris.some((id) => !(id >= 0 && id < vertexEl.count));
  if (bad) throw new MeshParseError("The PLY faces refer to vertices that do not exist.");
  return { positions: pos, indices: Uint32Array.from(tris), smooth: false };
}

export function parseScan(bytes: Uint8Array, format: "stl" | "ply"): Mesh {
  return format === "stl" ? parseStl(bytes) : parsePly(bytes);
}
