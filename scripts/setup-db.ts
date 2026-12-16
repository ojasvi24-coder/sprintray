import fs from "node:fs";
import { createDb } from "../src/db/client";
import { runMigrations, seed } from "../src/db/seed";

async function main() {
  const url = process.env.TURSO_DATABASE_URL ?? "file:data/practice.db";
  if (url.startsWith("file:")) { fs.mkdirSync("data", { recursive: true }); const f = url.slice(5); if (fs.existsSync(f)) fs.rmSync(f); }
  const { db } = createDb(url, process.env.TURSO_AUTH_TOKEN);
  await runMigrations(db);
  console.log("seeded", await seed(db));
}
main().catch((e) => { console.error(e); process.exit(1); });
