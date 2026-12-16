import { drizzle } from "drizzle-orm/libsql";
import { createClient } from "@libsql/client";
import * as schema from "./schema";

export function createDb(url: string, authToken?: string) {
  const client = createClient({ url, authToken });
  return { client, db: drizzle(client, { schema }) };
}
export type Db = ReturnType<typeof createDb>["db"];

// Local: file DB. Hosted: set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN (same code path).
const g = globalThis as unknown as { __practiceDb?: ReturnType<typeof createDb> };
function shared() {
  return (g.__practiceDb ??= createDb(process.env.TURSO_DATABASE_URL ?? "file:data/practice.db", process.env.TURSO_AUTH_TOKEN));
}
export const getDb = (): Db => shared().db;
export { schema };
