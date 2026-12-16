import { NextResponse } from "next/server";
import { getActor } from "@/auth/session";
import { getPatient } from "@/data/patients";
import { ForbiddenError } from "@/auth/permissions";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await ctx.params;
  if (!/^pt_\d{2,6}$/.test(id)) return NextResponse.json({ error: "invalid id" }, { status: 400 });
  try {
    const p = await getPatient(actor, id);
    return p ? NextResponse.json(p) : NextResponse.json({ error: "not found" }, { status: 404 });
  } catch (e) {
    if (e instanceof ForbiddenError) return NextResponse.json({ error: e.message }, { status: 403 });
    throw e;
  }
}
