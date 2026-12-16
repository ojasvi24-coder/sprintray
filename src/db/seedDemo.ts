import { and, eq, gt, lt, or } from "drizzle-orm";
import type { Db } from "./client";
import * as s from "./schema";
import { estimate, getCdt } from "@/domain/cdt";

/**
 * Clearly fictional scenarios for the demo flow. Each one exists so a specific screen has something
 * real to show: exhausted benefits, a claim Claim Shield should stop, a denial, overdue recalls,
 * unsigned notes, unpaid balances and unscheduled treatment. Runs once, on a freshly seeded database.
 */
export async function seedDemoScenarios(db: Db, now: Date, adultPatientIds: string[]) {
  const [maxedOut, shield, unscheduled, denied, owing, recallA, recallB] = adultPatientIds;
  const day = (offset: number, h = 9, m = 0) => { const d = new Date(now); d.setDate(d.getDate() + offset); d.setHours(h, m, 0, 0); return d.toISOString(); };
  const dateOnly = (offset: number) => day(offset, 12).slice(0, 10);

  const setPolicy = (patientId: string, carrier: string, annualMax: number, usedYtd: number) =>
    db.update(s.insurancePolicies).set({ carrier, annualMax, usedYtd, coverageBasic: 0.8, coverageMajor: 0.5 }).where(eq(s.insurancePolicies.patientId, patientId));
  await setPolicy(maxedOut, "Aetna", 150000, 150000);
  await setPolicy(shield, "Humana", 150000, 20000);
  await setPolicy(unscheduled, "Anthem", 150000, 60000);
  await setPolicy(denied, "Cigna Health", 150000, 40000);

  // Tomorrow's chairs. Clear whatever the generator put in those slots first, so nothing double-books.
  const book = async (id: string, patientId: string, op: number, hour: number, minutes: number, kind: string, code: string) => {
    const startsAt = day(1, hour), endsAt = new Date(new Date(startsAt).getTime() + minutes * 60_000).toISOString();
    const providerId = ["pr_raman", "pr_chen", "pr_hyg", "pr_park"][op - 1];
    await db.delete(s.appointments).where(and(or(eq(s.appointments.operatoryId, `op_${op}`), eq(s.appointments.providerId, providerId)), lt(s.appointments.startsAt, endsAt), gt(s.appointments.endsAt, startsAt)));
    await db.insert(s.appointments).values({ id, patientId, providerId, operatoryId: `op_${op}`, startsAt, endsAt, kind, status: "scheduled", note: code });
  };
  await book("ap_maxed", maxedOut, 2, 9, 90, "Crown prep and seat", "D2740");
  await book("ap_shield", shield, 1, 11, 45, "Filling", "D2391");
  // The unscheduled-treatment patient must have nothing booked from today on.
  await db.delete(s.appointments).where(and(eq(s.appointments.patientId, unscheduled), gt(s.appointments.startsAt, day(0, 0))));

  const item = async (id: string, patientId: string, code: string, tooth: string | null, status: "proposed" | "accepted") => {
    const def = getCdt(code);
    await db.insert(s.treatmentItems).values({ id, patientId, phase: 1, tooth, cdtCode: code, label: def.label, feeCents: def.feeCents, insuranceCents: estimate(code, null).insuranceCents, status });
  };
  await item("ti_maxed", maxedOut, "D2740", "26", "accepted");
  await item("ti_unsched_1", unscheduled, "D2740", "16", "accepted");
  await item("ti_unsched_2", unscheduled, "D2391", "14", "proposed");

  const claim = async (id: string, patientId: string, code: string, tooth: string | null, status: "draft" | "rejected", serviceOffset: number, rejectReason: string | null) => {
    const def = getCdt(code);
    await db.insert(s.claims).values({ id, patientId, carrier: status === "draft" ? "Humana" : "Cigna Health", status, createdAt: day(serviceOffset), dateOfService: dateOnly(serviceOffset), submittedAt: status === "rejected" ? day(serviceOffset + 1) : null, rejectReason });
    await db.insert(s.claimLines).values({ id: `cl_${id}`, claimId: id, cdtCode: code, tooth, feeCents: def.feeCents });
  };
  // Missing X-ray, missing narrative, and a crown on the same tooth three years ago.
  await claim("clm_shield", shield, "D2740", "46", "draft", -2, null);
  await db.insert(s.procedureHistory).values([
    { id: "ph_shield", patientId: shield, cdtCode: "D2740", tooth: "46", performedAt: dateOnly(-365 * 3) },
    { id: "ph_maxed_1", patientId: maxedOut, cdtCode: "D1110", tooth: null, performedAt: dateOnly(-200) },
    { id: "ph_maxed_2", patientId: maxedOut, cdtCode: "D1110", tooth: null, performedAt: dateOnly(-40) },
  ]);
  await claim("clm_denied", denied, "D2740", "36", "rejected", -21, "Missing pre-op radiograph reference");

  await db.insert(s.recalls).values([
    { id: "rc_1", patientId: recallA, kind: "Cleaning and exam", dueDate: dateOnly(-45), status: "due" },
    { id: "rc_2", patientId: recallB, kind: "Cleaning and exam", dueDate: dateOnly(-12), status: "due" },
    { id: "rc_3", patientId: denied, kind: "Periodic exam", dueDate: dateOnly(-90), status: "due" },
  ]);
  await db.insert(s.clinicalNotes).values([
    { id: "note_1", patientId: maxedOut, author: "Dr. Priya Raman", createdAt: day(-1, 16), body: "Fictional demo note. Fractured filling on 26 reviewed. Crown discussed, patient agreed." },
    { id: "note_2", patientId: owing, author: "Dr. Priya Raman", createdAt: day(-2, 15), body: "Fictional demo note. Periodic exam, no new findings. Home care reviewed." },
  ]);
  await db.insert(s.ledgerEntries).values([
    { id: "le_owe_1", patientId: owing, kind: "charge", amountCents: 21000, memo: "D2391 Filling", at: day(-40) },
    { id: "le_owe_2", patientId: owing, kind: "insurance_payment", amountCents: -12800, memo: "Insurance payment", at: day(-20) },
  ]);
}
