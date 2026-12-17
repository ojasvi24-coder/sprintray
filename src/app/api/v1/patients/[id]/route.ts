import { NextResponse } from "next/server";
import { getActor } from "@/server/session";
import { getPatient } from "@/server/patients";
import { ForbiddenError } from "@/lib/permissions";
import { isId } from "@/server/validate";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isId(id)) return NextResponse.json({ error: "invalid id" }, { status: 400 });
  try {
    const p = await getPatient(actor, id);
    return p ? NextResponse.json(p) : NextResponse.json({ error: "not found" }, { status: 404 });
  } catch (e) {
    if (e instanceof ForbiddenError) return NextResponse.json({ error: e.message }, { status: 403 });
    throw e;
  }
}
