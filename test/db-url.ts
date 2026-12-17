try { process.loadEnvFile(".env"); } catch { /* CI sets DATABASE_URL itself */ }
const url = new URL(process.env.DATABASE_URL ?? "postgresql://practice:practice_demo_only@localhost:5433/practice");
if (!url.pathname.endsWith("_test")) url.pathname = `${url.pathname}_test`;
export const TEST_DATABASE_URL = url.toString();
