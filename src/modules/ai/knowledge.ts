import fs from "node:fs";
import path from "node:path";

export interface Chunk { id: string; doc: string; title: string; text: string }
export interface Hit extends Chunk { score: number }

const STOP = new Set("a an and are as at be by can do for from has have how i in is it me my of on or our the to we what when where which who will with you your".split(" "));
export const tokenize = (s: string) => s.toLowerCase().replace(/[^a-z0-9$ ]+/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w)).map(stem);
/** A very small stemmer: enough to match "cancelling" to "cancel" and "hours" to "hour". */
const stem = (w: string) => w.replace(/(ing|ed|es|s)$/, (m) => (w.length - m.length >= 3 ? "" : m));

/** Splits a markdown file into one chunk per second-level heading, keeping the document title. */
export function chunkMarkdown(doc: string, md: string): Chunk[] {
  const lines = md.split(/\r?\n/);
  const title = lines.find((l) => l.startsWith("# "))?.slice(2).trim() ?? doc;
  const chunks: Chunk[] = [];
  let heading = title, buf: string[] = [];
  const flush = () => { const text = buf.join(" ").trim(); if (text) chunks.push({ id: `${doc}#${chunks.length}`, doc, title: heading === title ? title : `${title}: ${heading}`, text }); buf = []; };
  for (const l of lines) {
    if (l.startsWith("## ")) { flush(); heading = l.slice(3).trim(); }
    else if (!l.startsWith("# ")) buf.push(l.trim());
  }
  flush();
  return chunks;
}

/** BM25 over the chunks. Small corpus, so it is rebuilt from the files and kept in memory. */
export class Retriever {
  private tf: Map<string, number>[];
  private len: number[];
  private df = new Map<string, number>();
  constructor(readonly chunks: Chunk[]) {
    this.tf = chunks.map((c) => { const m = new Map<string, number>(); for (const t of tokenize(`${c.title} ${c.text}`)) m.set(t, (m.get(t) ?? 0) + 1); return m; });
    this.len = this.tf.map((m) => [...m.values()].reduce((a, b) => a + b, 0));
    for (const m of this.tf) for (const t of m.keys()) this.df.set(t, (this.df.get(t) ?? 0) + 1);
  }
  search(query: string, k = 3, minScore = 0.5): Hit[] {
    const q = [...new Set(tokenize(query))];
    const N = this.chunks.length, avg = this.len.reduce((a, b) => a + b, 0) / Math.max(1, N);
    const k1 = 1.4, b = 0.75;
    return this.chunks.map((c, i) => {
      let score = 0;
      for (const t of q) {
        const f = this.tf[i].get(t) ?? 0;
        if (!f) continue;
        const idf = Math.log(1 + (N - (this.df.get(t) ?? 0) + 0.5) / ((this.df.get(t) ?? 0) + 0.5));
        score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * this.len[i]) / avg)));
      }
      return { ...c, score };
    }).filter((h) => h.score >= minScore).sort((a, b) => b.score - a.score).slice(0, k);
  }
}

let cached: Retriever | null = null;
export function loadKnowledge(dir = path.join(process.cwd(), "docs", "kb")): Retriever {
  if (cached && dir === path.join(process.cwd(), "docs", "kb")) return cached;
  const chunks = fs.readdirSync(/*turbopackIgnore: true*/ dir).filter((f) => f.endsWith(".md")).sort().flatMap((f) => chunkMarkdown(f.replace(/\.md$/, ""), fs.readFileSync(path.join(/*turbopackIgnore: true*/ dir, f), "utf8")));
  const r = new Retriever(chunks);
  if (dir === path.join(process.cwd(), "docs", "kb")) cached = r;
  return r;
}
