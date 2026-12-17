import { DEFAULT_TZ } from "@/domain/time";
import { getDb } from "./db";

export async function getTimeZone(): Promise<string> {
  return (await getDb().practice.findFirst({ select: { timeZone: true } }))?.timeZone ?? DEFAULT_TZ;
}
