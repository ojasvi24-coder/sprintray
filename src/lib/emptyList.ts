/** What to say when a patient list has no rows. An empty filter must never be quoted back as a name. */
export function patientListEmpty(filter: string, total: number): { text: string; clearable: boolean } {
  const f = filter.trim();
  if (f) return { text: `No patient matches “${f}”.`, clearable: true };
  if (total === 0) return { text: "No patients yet. Add the first patient to start a chart.", clearable: false };
  return { text: "No patients to show.", clearable: false };
}
