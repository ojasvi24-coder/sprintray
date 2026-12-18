import { z } from "zod";

// One validated view of the environment. Import `env()` instead of reading process.env directly in new code.
// Providers that talk to the outside world (SMS, email, clearinghouse, payments) default to "sandbox";
// a production provider is enabled only by setting the matching *_PROVIDER variable explicitly.
const bool = z.enum(["true", "false"]).transform((v) => v === "true");

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required").refine((v) => /^postgres(ql)?:\/\//.test(v), "DATABASE_URL must be a postgres:// URL"),
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters"),
  AUTH_TRUST_HOST: bool.default(true),
  IDLE_MINUTES: z.coerce.number().int().min(1).max(480).default(30),
  DEMO_MODE: bool.default(true),
  CRON_SECRET: z.string().default(""),
  STORAGE_PROVIDER: z.enum(["local", "s3"]).default("local"),
  MESSAGING_PROVIDER: z.enum(["sandbox", "twilio", "smtp"]).default("sandbox"),
  CLEARINGHOUSE_PROVIDER: z.enum(["sandbox"]).default("sandbox"),
  PAYMENT_PROVIDER: z.enum(["sandbox", "stripe-test"]).default("sandbox"),
  STRIPE_SECRET_KEY: z.string().default(""),
  ANTHROPIC_API_KEY: z.string().default(""),
});

export type Env = z.infer<typeof schema>;

const KNOWN_WEAK_SECRETS = ["local-demo-secret-change-me-32-characters", "ci-only-secret-not-used-anywhere-else"];

export function parseEnv(source: Record<string, string | undefined> = process.env): Env {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment:\n${lines}\nCopy .env.example to .env and fix the values above.`);
  }
  const e = parsed.data;
  if (e.NODE_ENV === "production" && !e.DEMO_MODE && KNOWN_WEAK_SECRETS.includes(e.AUTH_SECRET)) {
    throw new Error("Invalid environment: AUTH_SECRET is a published demo value. Generate a new one before running with DEMO_MODE=false.");
  }
  if (e.PAYMENT_PROVIDER === "stripe-test" && !e.STRIPE_SECRET_KEY.startsWith("sk_test_")) {
    throw new Error("Invalid environment: PAYMENT_PROVIDER=stripe-test needs STRIPE_SECRET_KEY starting with sk_test_. Live keys are refused.");
  }
  return e;
}

let cached: Env | undefined;
export const env = (): Env => (cached ??= parseEnv());
