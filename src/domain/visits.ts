// Visit types and how long each usually takes. The booking form fills the length from here; the scheduler can change it.
export const VISIT_TYPES: { kind: string; minutes: number }[] = [
  { kind: "Exam and cleaning", minutes: 60 }, { kind: "Hygiene visit", minutes: 60 }, { kind: "Filling", minutes: 45 },
  { kind: "Crown prep", minutes: 90 }, { kind: "Same-day crown", minutes: 120 }, { kind: "Night guard delivery", minutes: 30 },
  { kind: "Retainer fitting", minutes: 30 }, { kind: "Emergency exam", minutes: 30 }, { kind: "Consultation", minutes: 30 },
];
export const DEFAULT_MINUTES = 60;
export const visitMinutes = (kind: string) => VISIT_TYPES.find((v) => v.kind === kind)?.minutes ?? DEFAULT_MINUTES;

/** The visit type a treatment item is usually booked as, by its procedure code. */
const KIND_FOR_CODE: Record<string, string> = {
  "SR-101": "Exam and cleaning", "SR-102": "Exam and cleaning", "SR-201": "Hygiene visit", "SR-202": "Hygiene visit", "SR-301": "Filling",
  "SR-401": "Crown prep", "SR-302": "Crown prep", "SR-901": "Night guard delivery", "SR-801": "Retainer fitting",
};
export const kindForCode = (code: string) => KIND_FOR_CODE[code] ?? "Consultation";

/** Hygiene-type visits go to a hygienist; everything else to a dentist. */
export const needsHygienist = (kind: string) => kind === "Hygiene visit" || kind === "Exam and cleaning";

/**
 * The chair each provider normally works in: the one they are booked into most often. A provider with no history gets the
 * chair at the same position in the list, so a new practice still starts with a sensible default.
 */
export function homeChairs(appts: readonly { providerId: string; operatoryId: string }[], providerIds: readonly string[], operatoryIds: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  providerIds.forEach((pid, i) => {
    const count = new Map<string, number>();
    for (const a of appts) if (a.providerId === pid && operatoryIds.includes(a.operatoryId)) count.set(a.operatoryId, (count.get(a.operatoryId) ?? 0) + 1);
    const best = [...count.entries()].sort((a, b) => b[1] - a[1] || operatoryIds.indexOf(a[0]) - operatoryIds.indexOf(b[0]))[0];
    const fallback = operatoryIds[i % Math.max(1, operatoryIds.length)];
    if (best || fallback) out[pid] = best ? best[0] : fallback;
  });
  return out;
}

const CATEGORY: Record<string, string> = {
  "Exam and cleaning": "hygiene", "Hygiene visit": "hygiene", "Filling": "filling", "Crown prep": "crown", "Same-day crown": "crown",
  "Night guard delivery": "appliance", "Retainer fitting": "appliance", "Emergency exam": "urgent", "Consultation": "consult",
};
const CATEGORY_LABEL: Record<string, string> = { hygiene: "cleaning", filling: "filling", crown: "crown", appliance: "appliance" };

/**
 * A message when the visit type does not fit the plan item it is linked to, else null. A cleaning cannot deliver a crown.
 * A consultation fits anything, and an item whose code has no usual visit type is not checked.
 */
export function kindMismatch(code: string, kind: string): string | null {
  const wanted = KIND_FOR_CODE[code];
  if (!wanted) return null;
  const a = CATEGORY[wanted], b = CATEGORY[kind];
  if (!a || !b || a === b || b === "consult") return null;
  return `${kind} does not match the linked ${CATEGORY_LABEL[a] ?? "treatment"} item. Choose ${wanted} or unlink the plan item.`;
}
