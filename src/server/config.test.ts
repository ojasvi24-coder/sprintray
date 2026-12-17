import fs from "node:fs";
import { describe, expect, it } from "vitest";

// Regression guard for docs/debugging-log.md, entry 1: "localhost" can stall for seconds or more before
// falling back to IPv4, and Docker publishes the database port on IPv4 only.
describe("database connection settings", () => {
  const files = [".env.example", "prisma.config.ts", "test/db-url.ts", ".github/workflows/ci.yml"];
  it.each(files)("%s connects by IPv4 address, not by the name localhost", (file) => {
    const urls = fs.readFileSync(file, "utf-8").match(/postgresql:\/\/[^\s"']+/g) ?? [];
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) expect(new URL(url).hostname).toBe("127.0.0.1");
  });
  it("publishes the port on 127.0.0.1 only", () => {
    expect(fs.readFileSync("docker-compose.yml", "utf-8")).toContain('"127.0.0.1:5433:5432"');
  });
});
