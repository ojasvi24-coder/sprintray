import { createDb } from "../src/db/client";
import { runMigrations } from "../src/db/seed";

// Applies pending migrations to an existing database without reseeding it.
async function main() {
  const { db } = createDb(process.env.TURSO_DATABASE_URL ?? "file:data/practice.db", process.env.TURSO_AUTH_TOKEN);
  await runMigrations(db);
  console.log("migrations applied");
}
main().catch((e) => { console.error(e); process.exit(1); });
