import type { Actor } from "@/server/audit";
import type { ToolDef, ToolOutcome } from "./tools";

export interface Msg { role: "user" | "assistant"; content: string }
export interface ProviderContext {
  actor: Actor; history: Msg[]; tools: ToolDef[];
  call(name: string, input: Record<string, unknown>): Promise<ToolOutcome & { denied?: boolean }>;
}
export interface CopilotProvider { readonly id: string; readonly mode: "mock" | "live"; respond(ctx: ProviderContext): Promise<string> }
