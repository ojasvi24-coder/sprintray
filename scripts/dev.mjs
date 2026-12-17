// `npm run dev`: warns when today's schedule is empty (a stale seed), then starts Next.js with the same arguments.
import { spawn } from "node:child_process";
import pg from "pg";

try { process.loadEnvFile(".env"); } catch { /* no .env: the warning below says what to do */ }

async function checkSchedule() {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 3000 });
  try {
    await client.connect();
    const tz = (await client.query('SELECT "timeZone" FROM "Practice" LIMIT 1')).rows[0]?.timeZone;
    if (!tz) return console.warn("\n[demo] The database has no data. Run `npm run setup` (or `npm run db:seed`).\n");
    const n = Number((await client.query(
      `SELECT count(*) FROM "Appointment" WHERE "deletedAt" IS NULL AND ("startsAt" AT TIME ZONE $1)::date = (now() AT TIME ZONE $1)::date`, [tz])).rows[0].count);
    const weekday = Number((await client.query(`SELECT extract(isodow FROM now() AT TIME ZONE $1) AS d`, [tz])).rows[0].d);
    if (n === 0 && weekday >= 6) console.warn("\n[demo] Today is a weekend and the practice books weekdays only, so today's schedule is empty. `npm run db:refresh-dates` moves the data to the nearest weekday (Friday for Saturday, Monday for Sunday).\n");
    else if (n === 0) console.warn("\n[demo] Today's schedule is empty, so the demo data is out of date. Run `npm run db:refresh-dates` (keeps your data) or `npm run db:reset` (wipes and reseeds).\n");
  } catch (e) {
    if (e?.code === "42P01") return console.warn("\n[demo] The database has no tables yet. Run `npm run setup` (or `npm run db:migrate` then `npm run db:seed`).\n");
    console.warn("\n[demo] Could not reach the database. Start it with `docker compose up -d --wait`, or run `npm run setup`.\n");
  } finally {
    await client.end().catch(() => {});
  }
}

await checkSchedule();
const next = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", ...process.argv.slice(2)], { stdio: "inherit" });
next.on("exit", (code) => process.exit(code ?? 0));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => next.kill(sig));
