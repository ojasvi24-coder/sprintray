import { cookies, headers } from "next/headers";
import { z } from "zod";
import { flags } from "@/modules/ai/flags";
import { verifyLimiter } from "@/modules/portal/rateLimit";
import { issueToken, PORTAL_COOKIE, PORTAL_TTL_S } from "@/modules/portal/session";
import { withPortalPractice } from "@/modules/portal/scope";
import { verifyPatient } from "@/modules/portal/server";

const body = z.object({ lastName: z.string().min(2).max(60), birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });

export async function POST(req: Request) {
  if (!flags.patientBot()) return Response.json({ error: "disabled" }, { status: 404 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Enter your last name and birth date." }, { status: 422 });
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  // Every attempt counts, right or wrong, per client, so guessing birth dates is slow and loud.
  if (!verifyLimiter.take(`${ip}`)) return Response.json({ error: "Too many tries. Please wait 15 minutes or call the office." }, { status: 429 });
  const id = await withPortalPractice(() => verifyPatient(parsed.data.lastName, parsed.data.birthDate));
  if (!id) return Response.json({ error: "We could not verify that. Check the spelling and date, or call the office." }, { status: 401 });
  (await cookies()).set(PORTAL_COOKIE, issueToken(id), { httpOnly: true, sameSite: "lax", path: "/", maxAge: PORTAL_TTL_S, secure: process.env.NODE_ENV === "production" && process.env.AUTH_TRUST_HOST !== "true" });
  return Response.json({ ok: true });
}

export async function DELETE() {
  (await cookies()).delete(PORTAL_COOKIE);
  return Response.json({ ok: true });
}
