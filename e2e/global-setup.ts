import { execSync } from "node:child_process";
import vitestSetup from "../test/global-setup";
import { TEST_DATABASE_URL } from "../test/db-url";

export default async function setup() {
  await vitestSetup(); // create and migrate the test database
  execSync("npx tsx prisma/seed.ts --force", { stdio: "inherit", env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL } });
}
