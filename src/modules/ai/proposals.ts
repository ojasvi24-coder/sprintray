import { createHash } from "node:crypto";
import { z } from "zod";
import { can, ForbiddenError, type Permission } from "@/lib/permissions";
import { agentActor, AGENT_ID } from "@/server/agent";
import { audit, type Actor } from "@/server/audit";
import { bookAppointment } from "@/server/booking";
import { getDb } from "@/server/db";
import { ValidationError } from "@/server/validate";

export const PROPOSAL_FEATURE = "copilot.proposal";
export type ProposalType = "book_appointment" | "send_message";
export interface Proposal { id: string; type: ProposalType; summary: string; payload: Record<string, unknown>; status: "suggested" | "approved" | "rejected" }

/** Who may approve each kind. The same permission the person would need to do it by hand. */
const APPROVAL_PERMISSION: Record<ProposalType, Permission> = { book_appointment: "schedule.write", send_message: "patient.demographics.write" };
const messagePayload = z.object({ patientId: z.string(), channel: z.enum(["sms", "email"]), body: z.string().min(1).max(600) });

export async function createProposal(actor: Actor, p: { type: ProposalType; summary: string; payload: Record<string, unknown> }): Promise<Proposal> {
  const db = getDb();
  const input = JSON.stringify({ type: p.type, payload: p.payload, requestedBy: actor.id });
  const row = await db.aiAction.create({ data: { feature: PROPOSAL_FEATURE, mode: process.env.ANTHROPIC_API_KEY ? "live" : "mock", inputHash: createHash("sha256").update(input).digest("hex").slice(0, 16), input, promptVersion: "copilot-v1", output: p.summary, status: "suggested", at: new Date() } });
  await audit(db, agentActor(actor), "propose", "ai_action", row.id, `${p.type} for=${actor.id}`);
  return { id: row.id, type: p.type, summary: p.summary, payload: p.payload, status: "suggested" };
}

export async function decideProposal(actor: Actor, id: string, accept: boolean) {
  const db = getDb();
  const row = await db.aiAction.findFirst({ where: { id, feature: PROPOSAL_FEATURE } });
  if (!row) throw new ValidationError("Proposal not found");
  if (row.status !== "suggested") throw new ValidationError("This proposal was already decided.");
  const { type, payload } = JSON.parse(row.input ?? "{}") as { type: ProposalType; payload: Record<string, unknown> };
  const perm = APPROVAL_PERMISSION[type];
  if (!perm || !can(actor.role, perm)) throw new ForbiddenError(perm ?? "ai.approve");
  // Claim the row first so two approvals cannot both run the action.
  const claimed = await db.aiAction.updateMany({ where: { id, status: "suggested" }, data: { status: accept ? "approved" : "rejected", approvedBy: actor.id, decidedAt: new Date() } });
  if (claimed.count === 0) throw new ValidationError("This proposal was already decided.");
  await audit(db, actor, accept ? "approve" : "reject", "ai_action", id, `${type} proposed by ${AGENT_ID}`);
  if (!accept) return { status: "rejected" as const };
  try {
    if (type === "book_appointment") await bookAppointment(actor, payload, { agent: AGENT_ID, approvedBy: actor.id });
    else if (type === "send_message") {
      const m = messagePayload.parse(payload);
      await audit(db, agentActor(actor), "send_simulated", "message", m.patientId, `channel=${m.channel} approved by ${actor.id}. Demo mode: nothing was sent.`);
    }
  } catch (e) {
    // The action failed (for example the slot was taken). Put the proposal back so it is not silently lost.
    await db.aiAction.update({ where: { id }, data: { status: "suggested", approvedBy: null, decidedAt: null } });
    throw e;
  }
  return { status: "approved" as const };
}
