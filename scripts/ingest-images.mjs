// Ingest public dental imagery into public/imaging with metadata stripped and opaque ids.
// Inputs (gitignored): data/raw/dentex/<extracted>, data/raw/alphadent/images/**
// Outputs: public/imaging/{pano,intraoral}/<id>.webp and src/data/imaging.json (attribution manifest).
// Original file names are NEVER kept: AlphaDent names encode patient sex and age.
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const walk = (d) => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]) : [];
const rng = (seed) => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const pick = (arr, n, seed) => { const r = rng(seed); return [...arr].sort(() => r() - 0.5).slice(0, n); };

const SOURCES = [
  { kind: "pano", dir: "data/raw/dentex", ext: /\.(png|jpe?g)$/i, count: 28, width: 2048, seed: 11,
    credit: { dataset: "DENTEX 2023", license: "CC BY 4.0", url: "https://zenodo.org/records/7812323", citation: "Hamamci et al., DENTEX challenge, MICCAI 2023 (arXiv 2305.19112)" } },
  { kind: "intraoral", dir: "data/raw/alphadent/images", ext: /\.jpe?g$/i, count: 12, width: 1600, seed: 5,
    credit: { dataset: "AlphaDent", license: "Apache-2.0", url: "https://github.com/ZFTurbo/AlphaDent", citation: "Sosnin et al., AlphaDent (arXiv 2507.22512)" } },
];

const manifest = [];
for (const s of SOURCES) {
  const files = walk(s.dir).filter((f) => s.ext.test(f) && !/(label|mask|ann)/i.test(f));
  console.log(s.kind, "candidates:", files.length);
  fs.mkdirSync(`public/imaging/${s.kind}`, { recursive: true });
  for (const f of pick(files, s.count, s.seed)) {
    const id = crypto.createHash("sha256").update(s.kind + f).digest("hex").slice(0, 10);
    const out = `public/imaging/${s.kind}/${id}.webp`;
    // sharp drops EXIF/XMP/ICC by default (no withMetadata call); re-encoding also drops PNG text chunks.
    let img = sharp(f).rotate();
    if (s.kind === "pano") {
      // Panoramics can carry burned-in side markers, dates or machine text near the left and bottom edges. Crop them.
      const m = await sharp(f).metadata();
      const l = Math.round(m.width * 0.04), b = Math.round(m.height * 0.04);
      img = img.extract({ left: l, top: 0, width: m.width - l, height: m.height - b });
    }
    const info = await img.resize({ width: s.width, withoutEnlargement: true }).webp({ quality: 80 }).toFile(out);
    manifest.push({ id, kind: s.kind, src: `/imaging/${s.kind}/${id}.webp`, width: info.width, height: info.height, bytes: info.size, ...s.credit });
  }
}
fs.mkdirSync("src/data", { recursive: true });
fs.writeFileSync("src/data/imaging.json", JSON.stringify(manifest, null, 2));
console.log("wrote", manifest.length, "images,", (manifest.reduce((a, m) => a + m.bytes, 0) / 1e6).toFixed(1), "MB");
