import { NextResponse } from "next/server";
import { getActor } from "@/server/session";
import { can } from "@/lib/permissions";
import { paletteSearch } from "@/server/search";

export async function GET(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  if (!can(actor.role, "case.read")) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  return NextResponse.json(await paletteSearch(actor, new URL(req.url).searchParams.get("q") ?? ""), { headers: { "Cache-Control": "no-store" } });
}
