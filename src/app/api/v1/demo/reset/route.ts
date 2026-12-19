import { NextResponse } from "next/server";
import { ForbiddenError } from "@/lib/permissions";
import { resetDemo } from "@/server/demoReset";
import { getActor } from "@/server/session";
import { ValidationError } from "@/server/validate";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST() {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  try { return NextResponse.json(await resetDemo(actor)); }
  catch (e) {
    if (e instanceof ForbiddenError) return NextResponse.json({ error: "Only a manager can reset the demo." }, { status: 403 });
    if (e instanceof ValidationError) return NextResponse.json({ error: e.message }, { status: 422 });
    throw e;
  }
}
