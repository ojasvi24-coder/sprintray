import { z } from "zod";
import { ForbiddenError } from "@/lib/permissions";
import { decideProposal } from "@/modules/ai/proposals";
import { getActor } from "@/server/session";
import { ValidationError } from "@/server/validate";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const parsed = z.object({ accept: z.boolean() }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 422 });
  try {
    return Response.json(await decideProposal(actor, (await ctx.params).id, parsed.data.accept), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof ForbiddenError) return Response.json({ error: "403: your role cannot approve that." }, { status: 403 });
    if (e instanceof ValidationError) return Response.json({ error: e.message }, { status: 422 });
    throw e;
  }
}
