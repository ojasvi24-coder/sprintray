// Frequency limits. ASSUMPTIONS for the demo, not any payer's real rules. Edit here only.
export interface FrequencyLimit { max: number; months: number; perTooth?: boolean }

export const FREQUENCY_LIMITS: Record<string, FrequencyLimit> = {
  "SR-101": { max: 2, months: 12 },
  "SR-102": { max: 1, months: 36 },
  "SR-104": { max: 1, months: 60 },
  "SR-201": { max: 2, months: 12 },
  "SR-301": { max: 1, months: 24, perTooth: true },
  "SR-401": { max: 1, months: 60, perTooth: true },
};

export interface Performed { procedureCode: string; tooth: string | null; performedAt: string }

/** The limit that a new `code` on `tooth` would break on `asOf`, or null. */
export function frequencyHit(code: string, tooth: string | null, history: readonly Performed[], asOf: Date): FrequencyLimit | null {
  const limit = FREQUENCY_LIMITS[code];
  if (!limit) return null;
  const from = new Date(asOf);
  from.setMonth(from.getMonth() - limit.months);
  const used = history.filter((h) => h.procedureCode === code && new Date(h.performedAt) >= from && (!limit.perTooth || h.tooth === tooth)).length;
  return used >= limit.max ? limit : null;
}
