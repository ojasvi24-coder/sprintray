import { createHash } from "node:crypto";
import { fixtureFromKey, fixtureGlb } from "@/lib/mesh-fixtures";

/** Serves the generated demo meshes. Nothing is read from disk: the bytes come from code. The session gate in proxy.ts still applies. */
export async function GET(req: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  const name = file.endsWith(".glb") ? fixtureFromKey(file) : null;
  if (!name) return new Response("Not found", { status: 404 });
  const bytes = fixtureGlb(name);
  const etag = `"${createHash("sha256").update(bytes).digest("hex").slice(0, 32)}"`;
  const headers = { "content-type": "model/gltf-binary", etag, "cache-control": "private, max-age=3600" };
  if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
  return new Response(new Blob([bytes as BlobPart]), { headers });
}
