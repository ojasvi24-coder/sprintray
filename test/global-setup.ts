// Creates a separate `<name>_test` database next to the dev one and migrates it. The dev data is untouched.
import { execSync } from "node:child_process";
import pg from "pg";
import { TEST_DATABASE_URL } from "./db-url";

export default async function setup() {
  const url = new URL(TEST_DATABASE_URL);
  const name = url.pathname.slice(1);
  url.pathname = "/postgres";
  const client = new pg.Client({ connectionString: url.toString() });
  try { await client.connect(); }
  catch { throw new Error("Tests need Postgres. Start it with `docker compose up -d --wait`."); }
  const found = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
  if (!found.rowCount) await client.query(`CREATE DATABASE "${name}"`);
  await client.end();
  execSync("npx prisma migrate deploy", { stdio: "pipe", env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL } });
}
