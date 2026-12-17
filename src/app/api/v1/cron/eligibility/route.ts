import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { verifyUpcoming } from "@/server/eligibility";

/** For a scheduler (cron, Task Scheduler, hosted cron). Bearer CRON_SECRET; disabled when it is unset. */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "disabled: set CRON_SECRET" }, { status: 503 });
  const got = Buffer.from(req.headers.get("authorization") ?? ""), want = Buffer.from(`Bearer ${secret}`);
  if (got.length !== want.length || !timingSafeEqual(got, want)) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  return NextResponse.json(await verifyUpcoming({ id: "system", role: "FRONT_DESK", name: "Scheduled job" }));
}
