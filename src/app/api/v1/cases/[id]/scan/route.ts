import { ForbiddenError } from "@/lib/permissions";
import { MAX_SCAN_BYTES } from "@/lib/scan-format";
import { attachScan } from "@/server/scans";
import { getActor } from "@/server/session";
import { ValidationError } from "@/server/validate";

/** Upload an STL or PLY scan for a case. multipart/form-data with one field named "file". */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor) return Response.json({ error: "Your session ended. Sign in again." }, { status: 401 });
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_SCAN_BYTES + 1024 * 1024) return Response.json({ error: `The file is larger than ${MAX_SCAN_BYTES / 1024 / 1024} MB.` }, { status: 413 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return Response.json({ error: "Choose a scan file first." }, { status: 422 });
  try {
    const { id } = await ctx.params;
    const out = await attachScan(actor, id, new Uint8Array(await file.arrayBuffer()), file.name);
    return Response.json(out, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof ForbiddenError) return Response.json({ error: "Your role cannot upload scans." }, { status: 403 });
    if (e instanceof ValidationError) return Response.json({ error: e.message }, { status: 422 });
    throw e;
  }
}
