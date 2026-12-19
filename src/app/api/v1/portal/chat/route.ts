import { cookies, headers } from "next/headers";
import { z } from "zod";
import { flags } from "@/modules/ai/flags";
import { portalReply } from "@/modules/portal/bot";
import { withPortalPractice } from "@/modules/portal/scope";
import { chatLimiter } from "@/modules/portal/rateLimit";
import { PORTAL_COOKIE, readToken } from "@/modules/portal/session";

const body = z.object({ message: z.string().min(1).max(500), transcript: z.array(z.object({ who: z.enum(["patient", "bot"]), text: z.string().max(600) })).max(30).default([]) });

export async function POST(req: Request) {
  if (!flags.patientBot()) return Response.json({ error: "disabled" }, { status: 404 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Message must be 1 to 500 characters." }, { status: 422 });
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!chatLimiter.take(ip)) return Response.json({ error: "Too many messages. Please wait a minute." }, { status: 429 });
  // The patient id comes only from the signed cookie. Nothing in the message or transcript can name one.
  const patientId = readToken((await cookies()).get(PORTAL_COOKIE)?.value);
  const reply = await withPortalPractice(() => portalReply(parsed.data.message, patientId, parsed.data.transcript));
  return Response.json({ ...reply, verified: !!patientId }, { headers: { "Cache-Control": "no-store" } });
}
