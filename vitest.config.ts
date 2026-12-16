import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: { hookTimeout: 60_000, testTimeout: 30_000, include: ["src/**/*.test.ts", "evals/**/*.test.ts"], exclude: ["recon/**", "node_modules/**"] },
});
