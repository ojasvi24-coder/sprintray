// One command from a fresh clone to a seeded database: `npm run setup`. Uses only Node built-ins.
import { execSync } from "node:child_process";
import { copyFileSync, existsSync } from "node:fs";

const run = (cmd) => { console.log(`\n> ${cmd}`); execSync(cmd, { stdio: "inherit" }); };

if (!existsSync(".env")) { copyFileSync(".env.example", ".env"); console.log("Created .env from .env.example"); }
run("npm install");
try { run("docker compose up -d --wait"); }
catch { console.error("\nCould not start Postgres. Is Docker running, and is port 5433 free?"); process.exit(1); }
run("npx prisma generate");
run("npx prisma migrate deploy");
run("npx tsx prisma/seed.ts");
console.log("\nReady. Start the app with: npm run dev");
