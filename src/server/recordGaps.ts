import { recordGaps, type RecordGap } from "@/domain/recordGaps";
import { getDb } from "./db";

/** Missing exam or X-ray records for a patient, given the procedures about to be accepted or delivered. */
export async function gapsForPatient(patientId: string, procedureCodes: string[], now = new Date()): Promise<RecordGap[]> {
  if (!procedureCodes.length) return [];
  const db = getDb();
  const [history, policy, patient] = await Promise.all([
    db.procedureHistory.findMany({ where: { patientId } }),
    db.insurancePolicy.findFirst({ where: { patientId } }),
    db.patient.findFirst({ where: { id: patientId }, select: { imagingAssetId: true, imagingAsset: { select: { kind: true } } } }),
  ]);
  const hasImage = patient?.imagingAsset?.kind === "pano" || patient?.imagingAsset?.kind === "intraoral";
  return recordGaps({ procedureCodes, carrier: policy?.carrier ?? null, history, hasImage, asOf: now });
}

export async function deliveryGaps(caseId: string, now = new Date()): Promise<RecordGap[]> {
  const c = await getDb().case.findUnique({ where: { id: caseId }, include: { treatmentItem: true } });
  return c?.treatmentItem ? gapsForPatient(c.patientId, [c.treatmentItem.procedureCode], now) : [];
}
