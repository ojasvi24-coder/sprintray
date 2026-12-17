import fs from "node:fs";
import { defineConfig } from "prisma/config";

if (fs.existsSync(".env")) process.loadEnvFile(".env");

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  datasource: { url: process.env.DATABASE_URL ?? "postgresql://practice:practice_demo_only@localhost:5433/practice" },
});
