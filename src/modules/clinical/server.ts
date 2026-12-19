import { createHash } from "node:crypto";
import { z } from "zod";
import { assertCan } from "@/lib/permissions";
import { agentActor } from "@/server/agent";
import { audit, created, type Actor } from "@/server/audit";
import { getDb } from "@/server/db";
import { id as idSchema, parse, ValidationError } from "@/server/validate";
import { draftSoap, incompleteSections, noteBody, type SoapDraft } from "./soap";

/** Drafting is logged with the agent as actor. The transcript is hashed, never stored: it names a patient. */
export async function createSoapDraft(actor: Actor, transcript: string): Promise<SoapDraft> {
  assertCan(actor.role, "clinical.write");
  const text = parse(z.string().min(1).max(6000), transcript);
  await audit(getDb(), agentActor(actor), "draft", "soap_note", undefined, `hash=${createHash("sha256").update(text).digest("hex").slice(0, 12)} for=${actor.id}`);
  return draftSoap(text);
}

const saveInput = z.object({ patientId: idSchema, subjective: z.string().max(4000), objective: z.string().max(4000), assessment: z.string().max(4000), plan: z.string().max(4000), draftWasEdited: z.boolean() });

/** The clinician's signature is what changes the record. Until this runs, the draft is only text on a screen. */
export async function signSoapNote(actor: Actor, raw: unknown) {
  assertCan(actor.role, "clinical.write");
  const i = parse(saveInput, raw);
  const missing = incompleteSections(i);
  if (missing.length) throw new ValidationError(`Complete these sections before signing: ${missing.join(", ")}.`);
  const db = getDb();
  const body = noteBody(i);
  const now = new Date();
  const note = await db.clinicalNote.create({ data: { patientId: i.patientId, body, author: actor.name, createdAt: now, signedAt: now, signedBy: actor.id } });
  await db.aiAction.create({ data: { feature: "soap.draft", mode: "mock", inputHash: createHash("sha256").update(body).digest("hex").slice(0, 16), promptVersion: "soap-v1", output: "Draft accepted and signed", status: "approved", approvedBy: actor.id, at: now, decidedAt: now } });
  await audit(db, actor, "create", "clinical_note", note.id, `signed from AI draft, edited=${i.draftWasEdited}`, created({ patientId: i.patientId, signedBy: actor.id }));
  return { id: note.id };
}
