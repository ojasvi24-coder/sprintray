import { z } from "zod";
import { can, ForbiddenError } from "@/lib/permissions";
import { flags } from "@/modules/ai/flags";
import { createSoapDraft } from "@/modules/clinical/server";
import { getActor } from "@/server/session";

export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return Response.json({ error: "unauthenticated" }, { status: 401 });
  if (!flags.clinicalAssist()) return Response.json({ error: "disabled" }, { status: 404 });
  if (!can(actor.role, "clinical.write")) return Response.json({ error: "forbidden" }, { status: 403 });
  const parsed = z.object({ transcript: z.string().min(1).max(6000) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Add some text first (up to 6000 characters)." }, { status: 422 });
  try { return Response.json(await createSoapDraft(actor, parsed.data.transcript), { headers: { "Cache-Control": "no-store" } }); }
  catch (e) { if (e instanceof ForbiddenError) return Response.json({ error: "forbidden" }, { status: 403 }); throw e; }
}
