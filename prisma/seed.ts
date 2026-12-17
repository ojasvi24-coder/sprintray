// `npm run db:seed` fills an empty database. `npm run db:reset` (--force) wipes it first.
import { createDb } from "../src/server/db";
import { isSeeded, seed, wipe } from "../src/server/seed";

async function main() {
  try { process.loadEnvFile(".env"); } catch { /* the environment already has DATABASE_URL */ }
  const db = createDb();
  try {
    if (await isSeeded(db)) {
      if (!process.argv.includes("--force")) return console.log("Database already has data. Use `npm run db:reset` to reseed.");
      await wipe(db);
    }
    const r = await seed(db);
    console.log(`Seeded ${r.patients} synthetic patients, 5 demo users and today's 26 appointments.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
