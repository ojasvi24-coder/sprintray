import fs from "node:fs";
import path from "node:path";
import { notFound } from "next/navigation";

const DIR = path.join(process.cwd(), "docs", "kb");
export const dynamic = "force-dynamic";

/** Shows one practice document. The name must match a real file in docs/kb, so no path can escape it. */
export default async function KbDoc({ params }: { params: Promise<{ doc: string }> }) {
  const { doc } = await params;
  const files = fs.readdirSync(/*turbopackIgnore: true*/ DIR).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3));
  if (!files.includes(doc)) notFound();
  const lines = fs.readFileSync(path.join(/*turbopackIgnore: true*/ DIR, `${doc}.md`), "utf8").split(/\r?\n/);
  return (
    <main className="mx-auto max-w-3xl p-4 sm:p-6">
      <p className="text-sm text-muted">Practice document</p>
      {lines.filter(Boolean).map((l, i) => l.startsWith("# ") ? <h1 key={i} className="text-2xl sm:text-[32px] font-semibold mt-1">{l.slice(2)}</h1>
        : l.startsWith("## ") ? <h2 key={i} className="text-xl font-semibold mt-6">{l.slice(3)}</h2> : <p key={i} className="mt-2 text-muted">{l}</p>)}
    </main>
  );
}
