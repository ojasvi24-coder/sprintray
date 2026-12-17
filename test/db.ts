import { DEMO_USERS } from "@/lib/demo";
import type { Actor } from "@/server/audit";
import { createDb, type Db } from "@/server/db";
import { seed, wipe } from "@/server/seed";
import { TEST_DATABASE_URL } from "./db-url";

process.env.DATABASE_URL = TEST_DATABASE_URL; // the data layer's getDb() reads this

/** A freshly seeded test database and one actor per role. */
export async function freshDb(now: Date) {
  const { getDb } = await import("@/server/db");
  const db: Db = getDb() ?? createDb(TEST_DATABASE_URL);
  await wipe(db);
  const ids = await seed(db, { now });
  const actor = (key: (typeof DEMO_USERS)[number]["key"]): Actor => {
    const u = DEMO_USERS.find((x) => x.key === key)!;
    return { id: ids.users[key], role: u.role, name: u.name };
  };
  return { db, ids, dentist: actor("dentist"), hygienist: actor("hygienist"), front: actor("front"), lab: actor("lab"), admin: actor("admin") };
}
