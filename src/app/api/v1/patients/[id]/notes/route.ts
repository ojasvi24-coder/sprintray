import { NextResponse } from "next/server";
import { ForbiddenError } from "@/lib/permissions";
import { getClinicalNotes } from "@/server/patients";
import { getActor } from "@/server/session";
import { isId } from "@/server/validate";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isId(id)) return NextResponse.json({ error: "invalid id" }, { status: 400 });
  try {
    return NextResponse.json(await getClinicalNotes(actor, id), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof ForbiddenError) return NextResponse.json({ error: e.message }, { status: 403 });
    throw e;
  }
}
