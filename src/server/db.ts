import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

export function createDb(url = process.env.DATABASE_URL) {
  if (!url) throw new Error("DATABASE_URL is not set. Run `npm run setup`, or copy .env.example to .env.");
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
}
export type Db = ReturnType<typeof createDb>;

const g = globalThis as unknown as { __prisma?: Db };
export const getDb = (): Db => (g.__prisma ??= createDb());
