import { z } from "zod";
import { liveKey } from "./flags";
import type { CopilotProvider, ProviderContext } from "./provider";
import { forProvider, Pseudonymizer, scrubText } from "./redact";

/**
 * A hosted-model provider using the Anthropic Messages API with tool use. The key comes from ANTHROPIC_API_KEY only.
 * STATUS: written against the public API shape and NOT exercised against the live service in this repository,
 * because no key was available. The mock provider is what the tests and the demo run.
 * PHI: tool results go through forProvider (denied keys removed, text scrubbed, names tokenized) before leaving the server.
 */
const SYSTEM = [
  "You are a staff assistant inside a dental practice management demo.",
  "Use the provided tools to answer. Never diagnose, never give clinical or emergency advice: refer people to the dentist or the practice phone, and to emergency services for emergencies.",
  "Write tools only create proposals that a person must approve. Never claim something was booked or sent.",
  "Patient names appear as tokens like 'Patient A'. Use the tokens as given.",
  "Keep answers short. If a tool says forbidden, say the person's role cannot do that.",
].join(" ");

interface Block { type: string; id?: string; name?: string; input?: Record<string, unknown>; text?: string; tool_use_id?: string; content?: string }

export const liveProvider: CopilotProvider = {
  id: "anthropic-messages", mode: "live",
  async respond(ctx: ProviderContext) {
    const key = liveKey();
    if (!key) throw new Error("ANTHROPIC_API_KEY is not set");
    const names = new Pseudonymizer();
    const tools = ctx.tools.map((t) => ({ name: t.name, description: t.description, input_schema: z.toJSONSchema(t.input) }));
    const messages: { role: "user" | "assistant"; content: string | Block[] }[] = ctx.history.slice(-10).map((m) => ({ role: m.role, content: scrubText(m.content) }));
    for (let round = 0; round < 5; round++) {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST", signal: AbortSignal.timeout(12_000), headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({ model: process.env.COPILOT_MODEL ?? "claude-sonnet-5-5", max_tokens: 800, system: SYSTEM, tools, messages }),
      });
      if (!res.ok) throw new Error(`Model provider returned HTTP ${res.status}`);
      const body = (await res.json()) as { content: Block[]; stop_reason: string };
      const uses = body.content.filter((b) => b.type === "tool_use");
      if (body.stop_reason !== "tool_use" || uses.length === 0) return names.restore(body.content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim());
      messages.push({ role: "assistant", content: body.content });
      const results: Block[] = [];
      for (const u of uses) {
        const out = await ctx.call(u.name!, u.input ?? {});
        // Register every patient name in the result so it is tokenized, including names found by search.
        JSON.stringify(out.data, (_k, v) => { if (typeof v === "string" && /^[A-Z][a-z]+ [A-Z][A-Za-z' -]+$/.test(v)) names.register(v); return v; });
        results.push({ type: "tool_result", tool_use_id: u.id, content: JSON.stringify(forProvider(out.data, names)) });
      }
      messages.push({ role: "user", content: results });
    }
    return "I could not finish that. Try a narrower question.";
  },
};
