import { triangleCount, type Mesh } from "./geometry";

/** Per-vertex normals, area weighted. Faces that are flipped or degenerate contribute as they are, so a broken mesh looks broken. */
function smoothNormals(m: Mesh): Float32Array {
  const p = m.positions, nrm = new Float32Array(p.length);
  for (let t = 0; t < triangleCount(m); t++) {
    const [a, b, c] = [m.indices[t * 3], m.indices[t * 3 + 1], m.indices[t * 3 + 2]];
    const ux = p[b * 3] - p[a * 3], uy = p[b * 3 + 1] - p[a * 3 + 1], uz = p[b * 3 + 2] - p[a * 3 + 2];
    const vx = p[c * 3] - p[a * 3], vy = p[c * 3 + 1] - p[a * 3 + 1], vz = p[c * 3 + 2] - p[a * 3 + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const v of [a, b, c]) { nrm[v * 3] += x; nrm[v * 3 + 1] += y; nrm[v * 3 + 2] += z; }
  }
  for (let i = 0; i < nrm.length; i += 3) {
    const l = Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2]);
    if (l > 0) { nrm[i] /= l; nrm[i + 1] /= l; nrm[i + 2] /= l; } else nrm[i + 2] = 1;
  }
  return nrm;
}

/** Splits shared vertices so each triangle carries its own flat normal. */
function unweld(m: Mesh): Mesh {
  const n = triangleCount(m), positions = new Float32Array(n * 9), indices = new Uint32Array(n * 3);
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) {
    const v = m.indices[t * 3 + k];
    positions.set(m.positions.subarray(v * 3, v * 3 + 3), (t * 3 + k) * 3);
    indices[t * 3 + k] = t * 3 + k;
  }
  return { positions, indices, smooth: true };
}

const pad = (len: number) => (4 - (len % 4)) % 4;

/** Binary glTF 2.0 with positions, normals and uint32 indices. Byte for byte the same for the same mesh. */
export function toGlb(input: Mesh, name: string): Uint8Array {
  const m = input.smooth ? input : unweld(input);
  const normals = smoothNormals(m);
  const posBytes = m.positions.byteLength, nrmBytes = normals.byteLength, idxBytes = m.indices.byteLength;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < m.positions.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], m.positions[i + k]); max[k] = Math.max(max[k], m.positions[i + k]); }

  const json = {
    asset: { version: "2.0", generator: "sprintray-practice mesh-fixtures (generated in code)" },
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name }],
    meshes: [{ name, primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, mode: 4 }] }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: m.positions.length / 3, type: "VEC3", min, max },
      { bufferView: 1, componentType: 5126, count: normals.length / 3, type: "VEC3" },
      { bufferView: 2, componentType: 5125, count: m.indices.length, type: "SCALAR" },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: posBytes, target: 34962 },
      { buffer: 0, byteOffset: posBytes, byteLength: nrmBytes, target: 34962 },
      { buffer: 0, byteOffset: posBytes + nrmBytes, byteLength: idxBytes, target: 34963 },
    ],
    buffers: [{ byteLength: posBytes + nrmBytes + idxBytes }],
  };
  let jsonBytes = new TextEncoder().encode(JSON.stringify(json));
  jsonBytes = Uint8Array.from([...jsonBytes, ...new Array(pad(jsonBytes.length)).fill(0x20)]);
  const binLen = posBytes + nrmBytes + idxBytes, binPadded = binLen + pad(binLen);
  const total = 12 + 8 + jsonBytes.length + 8 + binPadded;
  const out = new Uint8Array(total), view = new DataView(out.buffer);
  view.setUint32(0, 0x46546c67, true); view.setUint32(4, 2, true); view.setUint32(8, total, true);
  view.setUint32(12, jsonBytes.length, true); view.setUint32(16, 0x4e4f534a, true); out.set(jsonBytes, 20);
  const binStart = 20 + jsonBytes.length;
  view.setUint32(binStart, binPadded, true); view.setUint32(binStart + 4, 0x004e4942, true);
  const body = binStart + 8;
  out.set(new Uint8Array(m.positions.buffer, m.positions.byteOffset, posBytes), body);
  out.set(new Uint8Array(normals.buffer), body + posBytes);
  out.set(new Uint8Array(m.indices.buffer, m.indices.byteOffset, idxBytes), body + posBytes + nrmBytes);
  return out;
}
