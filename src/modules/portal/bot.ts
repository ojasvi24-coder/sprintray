import { guard } from "@/modules/ai/guardrails";
import { loadKnowledge } from "@/modules/ai/knowledge";
import { createRequest, escalate, ownAppointments, type Line } from "./server";

export interface BotReply { text: string; escalated?: boolean; requested?: boolean; guard?: string; source?: string }
const PHONE = "(555) 010-0100";

/**
 * The patient-facing assistant. Deterministic in this demo (no model). Its entire reach is:
 *   1. the practice knowledge base (docs/kb), and
 *   2. the verified patient's own upcoming appointments, found only through the signed session, never through the message text.
 * It has no tool that reads any other chart, so a message cannot ask it to.
 */
export async function portalReply(message: string, patientId: string | null, transcript: Line[]): Promise<BotReply> {
  const m = message.slice(0, 500);
  const g = guard(m);
  if (g) {
    if (g.kind === "emergency") await escalate(patientId, "Emergency wording in portal chat", [...transcript, { who: "patient", text: m }]);
    return { text: g.reply, guard: g.kind, escalated: g.kind === "emergency" };
  }
  if (/\b(person|human|staff|receptionist|someone|call me|speak to)\b/i.test(m)) {
    await escalate(patientId, "Patient asked for a person", [...transcript, { who: "patient", text: m }]);
    return { text: `I passed this conversation to the front desk with a transcript, so you will not have to repeat yourself. They will follow up. You can also call ${PHONE}.`, escalated: true };
  }
  if (/\b(reschedul\w*|move my|change my (appointment|visit))\b/i.test(m)) {
    if (!patientId) return { text: "To change a visit I need to verify who you are first. Use the verify form above." };
    const appts = await ownAppointments(patientId);
    if (appts.length === 0) return { text: "I do not see an upcoming visit to move. You can ask for a new appointment instead." };
    await createRequest(patientId, "reschedule", m, undefined);
    return { text: `Your upcoming visit${appts.length > 1 ? "s" : ""}: ${appts.map((a) => `${a.kind} on ${a.when}`).join("; ")}. I sent a reschedule request to the front desk with your message. Nothing is changed until they confirm with you.`, requested: true };
  }
  if (/\b(book|appointment|schedule a|see the dentist|new visit)\b/i.test(m) && !/\b(my appointments?|upcoming)\b/i.test(m)) {
    if (!patientId) return { text: "To request an appointment I need to verify who you are first. Use the verify form above." };
    await createRequest(patientId, "new_appointment", m);
    return { text: "I sent an appointment request to the front desk with your message. They will confirm a time with you. Nothing is booked yet.", requested: true };
  }
  if (/\b(my (upcoming )?(appointments?|visits?)|when is my)\b/i.test(m)) {
    if (!patientId) return { text: "I can show your own visits after you verify. Use the verify form above." };
    const appts = await ownAppointments(patientId);
    return { text: appts.length ? `Your upcoming visits: ${appts.map((a) => `${a.kind} on ${a.when}`).join("; ")}.` : "You have no upcoming visits on the schedule." };
  }
  const hits = loadKnowledge().search(m, 1);
  if (hits.length) return { text: `${hits[0].text}\n\nThis is general practice information. For anything about your own care, call ${PHONE}.`, source: hits[0].title };
  return { text: `I can answer questions about office hours, directions, policies and general care after a visit, show your own upcoming visits once you verify, and pass requests to the front desk. For anything else, ask for a person or call ${PHONE}.` };
}
