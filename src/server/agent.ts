import type { Role } from "@/lib/permissions";
import type { Actor } from "./audit";

/** The copilot's identity in the audit log. It never holds a permission of its own: every call carries the human's role. */
export const AGENT_ID = "agent:copilot";
export const agentActor = (human: Actor): Actor => ({ id: AGENT_ID, role: "AGENT" as unknown as Role, name: `Copilot for ${human.name}` });
