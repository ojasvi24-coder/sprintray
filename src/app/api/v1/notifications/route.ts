import { NextResponse } from "next/server";
import { can } from "@/lib/permissions";
import { listCases } from "@/server/cases";
import { getActor } from "@/server/session";
import { getToday } from "@/server/today";

/** What needs attention for the signed-in role. Built from the same data as the Today board. */
export async function GET() {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const headers = { "Cache-Control": "no-store" };
  if (can(actor.role, "patient.read")) {
    const sections = await getToday(actor);
    const items = sections.flatMap((s) => s.items.slice(0, 2).map((i) => ({ id: `${s.id}-${i.key}`, title: i.title, detail: i.detail, href: i.action.kind === "link" ? i.action.href : actor.homePath })));
    return NextResponse.json({ total: sections.reduce((n, s) => n + s.total, 0), items: items.slice(0, 6) }, { headers });
  }
  if (!can(actor.role, "case.read")) return NextResponse.json({ total: 0, items: [] }, { headers });
  const open = (await listCases(actor)).filter((c) => !["delivered", "billed"].includes(c.state));
  return NextResponse.json({ total: open.length, items: open.slice(0, 6).map((c) => ({ id: c.id, title: `${c.indication.replace(/_/g, " ")} for ${c.patient}`, detail: c.state.replace(/_/g, " "), href: `/cases/${c.id}` })) }, { headers });
}
