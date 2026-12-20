export interface AgingEntry { amountCents: number; at: Date | string }
export const BUCKETS = ["0-30", "31-60", "61-90", "90+"] as const;
export type Bucket = (typeof BUCKETS)[number];
export type Aged = Record<Bucket, number> & { total: number };

const DAY = 864e5;
const bucketOf = (days: number): Bucket => (days <= 30 ? "0-30" : days <= 60 ? "31-60" : days <= 90 ? "61-90" : "90+");

/**
 * Ages what a patient still owes. Charges are positive and payments negative. Payments settle the oldest
 * charges first, so what remains is the newest billing and the buckets show how long it has been open.
 */
export function ageBalance(entries: readonly AgingEntry[], asOf: Date): Aged {
  const out: Aged = { "0-30": 0, "31-60": 0, "61-90": 0, "90+": 0, total: 0 };
  const sorted = [...entries].sort((a, b) => +new Date(a.at) - +new Date(b.at));
  const open: { at: number; left: number }[] = [];
  let credit = 0;
  for (const e of sorted) {
    if (e.amountCents > 0) open.push({ at: +new Date(e.at), left: e.amountCents });
    else credit += -e.amountCents;
  }
  for (const c of open) { const used = Math.min(c.left, credit); c.left -= used; credit -= used; }
  for (const c of open) if (c.left > 0) { out[bucketOf(Math.max(0, Math.floor((+asOf - c.at) / DAY)))] += c.left; out.total += c.left; }
  return out;
}
