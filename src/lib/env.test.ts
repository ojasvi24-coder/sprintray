import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

const base = { DATABASE_URL: "postgresql://u:p@localhost:5432/db", AUTH_SECRET: "x".repeat(40) };

describe("parseEnv", () => {
  it("accepts a minimal valid environment and defaults every provider to sandbox", () => {
    const e = parseEnv(base);
    expect(e.MESSAGING_PROVIDER).toBe("sandbox");
    expect(e.PAYMENT_PROVIDER).toBe("sandbox");
    expect(e.IDLE_MINUTES).toBe(30);
  });
  it("rejects a missing or non-postgres database url", () => {
    expect(() => parseEnv({ AUTH_SECRET: base.AUTH_SECRET })).toThrow(/DATABASE_URL/);
    expect(() => parseEnv({ ...base, DATABASE_URL: "file:./x.db" })).toThrow(/postgres/);
  });
  it("rejects a short auth secret", () => {
    expect(() => parseEnv({ ...base, AUTH_SECRET: "short" })).toThrow(/AUTH_SECRET/);
  });
  it("refuses a published demo secret in production with demo mode off", () => {
    expect(() => parseEnv({ ...base, NODE_ENV: "production", DEMO_MODE: "false", AUTH_SECRET: "local-demo-secret-change-me-32-characters" })).toThrow(/published demo value/);
  });
  it("refuses live payment keys", () => {
    expect(() => parseEnv({ ...base, PAYMENT_PROVIDER: "stripe-test", STRIPE_SECRET_KEY: "sk_live_abc" })).toThrow(/sk_test_/);
    expect(parseEnv({ ...base, PAYMENT_PROVIDER: "stripe-test", STRIPE_SECRET_KEY: "sk_test_abc" }).PAYMENT_PROVIDER).toBe("stripe-test");
  });
});
