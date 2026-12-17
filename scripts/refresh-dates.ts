// `npm run db:refresh-dates` moves the seeded schedule, cases, claims and notes so the seed's "today" is today again.
// Nothing is deleted. `--dry-run` only reports.
import { createDb } from "../src/server/db";
import { refreshDates } from "../src/server/refreshDates";

async function main() {
  try { process.loadEnvFile(".env"); } catch { /* the environment already has DATABASE_URL */ }
  const db = createDb();
  try {
    const r = await refreshDates(db, { dryRun: process.argv.includes("--dry-run") });
    if (!r.anchor) return console.log("No appointments found. Run `npm run db:reset` to seed.");
    const weekend = r.target === r.today ? "" : ` Today (${r.today}) is a weekend and the practice books weekdays only, so the nearest weekday is used.`;
    if (r.shiftedDays === 0) return console.log(`Dates are already current (${r.target}).${weekend}`);
    const verb = process.argv.includes("--dry-run") ? "Would move" : "Moved";
    console.log(`${verb} the demo data by ${r.shiftedDays} business days (Monday to Friday): ${r.anchor} becomes ${r.target}.${weekend}`);
  } finally {
    await db.$disconnect();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
