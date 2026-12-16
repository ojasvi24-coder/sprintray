import { NextResponse } from "next/server";
import { getActor } from "@/auth/session";
import { can } from "@/auth/permissions";
import { paletteSearch } from "@/data/search";

export async function GET(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  if (!can(actor.role, "patient.read")) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  return NextResponse.json(await paletteSearch(actor, new URL(req.url).searchParams.get("q") ?? ""), { headers: { "Cache-Control": "no-store" } });
}
