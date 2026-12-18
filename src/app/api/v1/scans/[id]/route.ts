import { ForbiddenError } from "@/lib/permissions";
import { readScan } from "@/server/scans";
import { getActor } from "@/server/session";
import { ValidationError } from "@/server/validate";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor) return Response.json({ error: "unauthenticated" }, { status: 401 });
  try {
    const { id } = await ctx.params;
    const scan = await readScan(actor, id);
    if (!scan) return new Response("Not found", { status: 404 });
    return new Response(new Blob([new Uint8Array(scan.bytes)]), { headers: { "content-type": scan.contentType, "cache-control": "private, no-store", "x-content-type-options": "nosniff", "content-disposition": "inline" } });
  } catch (e) {
    if (e instanceof ForbiddenError) return Response.json({ error: "forbidden" }, { status: 403 });
    if (e instanceof ValidationError) return new Response("Not found", { status: 404 });
    throw e;
  }
}
