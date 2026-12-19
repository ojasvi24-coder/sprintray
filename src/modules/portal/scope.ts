import { getDb } from "@/server/db";
import { runUnscoped, runWithPractice } from "@/server/tenancy";

/**
 * The public portal has no signed-in staff user, so it needs a practice from somewhere else.
 * Until each practice has its own portal address, it serves the oldest practice only. That is a
 * documented limit: patients of other practices cannot use the portal yet, and nothing leaks across practices.
 */
export async function withPortalPractice<T>(fn: () => Promise<T>): Promise<T> {
  const first = await runUnscoped(() => getDb().practice.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true } }));
  if (!first) throw new Error("No practice exists yet.");
  return runWithPractice(first.id, fn);
}
