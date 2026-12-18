import { z } from "zod";
import { can, ForbiddenError } from "@/lib/permissions";
import { askData } from "@/modules/insights/server";
import { getActor } from "@/server/session";

export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return Response.json({ error: "unauthenticated" }, { status: 401 });
  if (!can(actor.role, "insights.read")) return Response.json({ error: "forbidden" }, { status: 403 });
  const parsed = z.object({ question: z.string().min(1).max(300) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Type a question (up to 300 characters)." }, { status: 422 });
  try { return Response.json(await askData(actor, parsed.data.question), { headers: { "Cache-Control": "no-store" } }); }
  catch (e) { if (e instanceof ForbiddenError) return Response.json({ error: "forbidden" }, { status: 403 }); throw e; }
}
