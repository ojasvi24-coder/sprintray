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
