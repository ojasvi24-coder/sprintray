import { ForbiddenError } from "@/lib/permissions";
import { getActor } from "./session";
import { ValidationError } from "./validate";

export type ActionResult<T = unknown> = ({ ok: true } & T) | { ok: false; status: 401 | 403 | 422; error: string };

/** Shared wrapper for server actions: session check, then expected errors become results with a status. */
export async function runAction<T extends object = object>(fn: (actor: NonNullable<Awaited<ReturnType<typeof getActor>>>) => Promise<T | void>): Promise<ActionResult<T>> {
  const actor = await getActor();
  if (!actor) return { ok: false, status: 401, error: "Your session ended. Sign in again." };
  try { return { ok: true, ...((await fn(actor)) as T) }; }
  catch (e) {
    if (e instanceof ForbiddenError) return { ok: false, status: 403, error: "403: your role cannot do that." };
    if (e instanceof ValidationError) return { ok: false, status: 422, error: e.message };
    throw e;
  }
}
