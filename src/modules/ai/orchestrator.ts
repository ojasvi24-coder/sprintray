import { agentActor } from "@/server/agent";
import { audit, type Actor } from "@/server/audit";
import { getDb } from "@/server/db";
import { flags, liveKey } from "./flags";
import { guard } from "./guardrails";
import { liveProvider } from "./liveProvider";
import { mockProvider } from "./mockProvider";
import type { CopilotProvider, Msg, ProviderContext } from "./provider";
import type { Proposal } from "./proposals";
import { callTool, toolsFor, type Citation } from "./tools";

export type CopilotEvent =
  | { type: "tool"; name: string; status: "done" | "denied" | "error" }
  | { type: "text"; text: string }
  | { type: "citations"; items: Citation[] }
  | { type: "proposal"; proposal: Proposal }
  | { type: "guard"; kind: string }
  | { type: "done"; mode: "mock" | "live" };

export const pickProvider = (): CopilotProvider => (liveKey() && process.env.COPILOT_PROVIDER !== "mock" ? liveProvider : mockProvider);

export interface RunResult { text: string; tools: { name: string; denied: boolean }[]; citations: Citation[]; proposals: Proposal[]; guard: string | null; mode: "mock" | "live" }

/** One turn. Guardrails first, then the provider with a tool bridge that enforces the human's role and audits every step. */
export async function runCopilot(actor: Actor, history: Msg[], emit: (e: CopilotEvent) => void = () => {}, provider = pickProvider()): Promise<RunResult> {
  const result: RunResult = { text: "", tools: [], citations: [], proposals: [], guard: null, mode: provider.mode };
  if (!flags.copilot()) { result.text = "The copilot is turned off for this practice."; emit({ type: "text", text: result.text }); emit({ type: "done", mode: provider.mode }); return result; }
  const db = getDb();
  const last = history.filter((m) => m.role === "user").at(-1)?.content.slice(0, 2000) ?? "";
  await audit(db, agentActor(actor), "chat", "copilot", undefined, `mode=${provider.mode} for=${actor.id}`); // message text is not stored: it may name a patient

  const g = guard(last);
  if (g) {
    result.guard = g.kind; result.text = g.reply;
    await audit(db, agentActor(actor), "guardrail", "copilot", undefined, `kind=${g.kind} for=${actor.id}`);
    emit({ type: "guard", kind: g.kind }); emit({ type: "text", text: g.reply }); emit({ type: "done", mode: provider.mode });
    return result;
  }
  const tools = toolsFor(actor);
  const ctxFor = (): ProviderContext => ({
    actor, history: [...history.slice(0, -1), { role: "user", content: last }], tools,
    async call(name, input) {
      const out = await callTool(actor, name, input);
      const denied = !!out.denied;
      result.tools.push({ name, denied });
      emit({ type: "tool", name, status: denied ? "denied" : out.error ? "error" : "done" });
      for (const c of out.citations) if (!result.citations.some((x) => x.href === c.href && x.label === c.label)) result.citations.push(c);
      if (out.proposal) { result.proposals.push(out.proposal); emit({ type: "proposal", proposal: out.proposal }); }
      return out;
    },
  });
  let text: string;
  try { text = await provider.respond(ctxFor()); }
  catch (e) {
    // The model could not be reached (no network, an error, a timeout). The built-in router answers instead, and the answer says so.
    if (provider.mode === "mock") throw e;
    await audit(db, agentActor(actor), "ai_fallback", "copilot", undefined, `model failed for=${actor.id}`);
    result.tools = []; result.citations = []; result.proposals = []; result.mode = "mock";
    text = `${await mockProvider.respond(ctxFor())}\n\n(The language model could not be reached, so this answer came from the built-in demo router.)`;
  }
  result.text = text;
  if (result.citations.length) emit({ type: "citations", items: result.citations.slice(0, 8) });
  emit({ type: "text", text }); emit({ type: "done", mode: result.mode });
  return result;
}
