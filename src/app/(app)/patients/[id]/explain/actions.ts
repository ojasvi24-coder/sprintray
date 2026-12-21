"use server";
import { assertCan } from "@/lib/permissions";
import { audit } from "@/server/audit";
import { getDb } from "@/server/db";
import { runAction } from "@/server/action";
import { id as idSchema, parse } from "@/server/validate";

/** Demo e-consent: records that the explanation was shown and agreed to. It is not a legal consent form. */
export async function consentDemoAction(patientId: string) {
  return runAction(async (a) => {
    assertCan(a.role, "patient.read");
    await audit(getDb(), a, "create", "demo_consent", parse(idSchema, patientId), "plan explainer, demo only");
  });
}
