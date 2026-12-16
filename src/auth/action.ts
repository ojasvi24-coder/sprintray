import { getActor } from "./session";
import { ForbiddenError } from "./permissions";
import { ValidationError } from "@/data/chart";

export type ActionResult = { ok: true } | { ok: false; error: string };

/** Shared wrapper for server actions: session check, then expected errors become messages. */
export async function runAction(fn: (actor: NonNullable<Awaited<ReturnType<typeof getActor>>>) => Promise<unknown>): Promise<ActionResult> {
  const actor = await getActor();
  if (!actor) return { ok: false, error: "Your session ended. Sign in again." };
  try { await fn(actor); return { ok: true }; }
  catch (e) {
    if (e instanceof ForbiddenError) return { ok: false, error: "Your role cannot do that." };
    if (e instanceof ValidationError) return { ok: false, error: e.message };
    throw e;
  }
}
