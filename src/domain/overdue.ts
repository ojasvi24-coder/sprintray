import { zonedParts } from "./time";

/** Whole calendar days past the due date on the practice clock. 0 when it is due today or later, or the case is already delivered. */
export function overdueDays(dueAt: string | Date | null | undefined, state: string, tz: string, now: Date = new Date()): number {
  if (!dueAt || state === "delivered" || state === "billed") return 0;
  const due = zonedParts(dueAt, tz).date, today = zonedParts(now, tz).date;
  if (due >= today) return 0;
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${due}T00:00:00Z`)) / 86_400_000);
}
