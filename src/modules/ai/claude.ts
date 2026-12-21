import { audit, type Actor } from "@/server/audit";
import { getDb } from "@/server/db";
import { liveKey } from "./flags";
import { scrubText } from "./redact";

/**
 * The one place the app calls a hosted model for the demo features. Server only: the key is read from the
 * environment here and never reaches the browser. A call returns null when there is no key, the user is over
 * the rate limit, the request times out or fails, or the answer is empty. Callers then use their deterministic
 * version, so a feature never shows a blank or broken state. Only fictional demo data is ever sent.
 */
const WINDOW_MS = 60_000, LIMIT = 10, MAX_TOKENS_CAP = 600, TIMEOUT_MS = 8_000;
const hits: Map<string, number[]> = ((globalThis as { __aiHits?: Map<string, number[]> }).__aiHits ??= new Map());

export function rateLimited(userId: string, now = Date.now()): boolean {
  const recent = (hits.get(userId) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= LIMIT) { hits.set(userId, recent); return true; }
  recent.push(now); hits.set(userId, recent);
  if (hits.size > 500) for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW_MS)) hits.delete(k);
  return false;
}

export const AI_FEATURES = ["copilot", "scribe", "claim-shield", "gap-filler", "plan-explainer", "xray-review", "command-bar", "briefing", "lab-eta"] as const;
export type AiFeature = (typeof AI_FEATURES)[number];

export interface ClaudeResult { text: string; mode: "ai" }

export async function askClaude(opts: { actor: Actor; feature: AiFeature; system: string; prompt: string; maxTokens?: number; timeoutMs?: number }): Promise<ClaudeResult | null> {
  const key = liveKey();
  if (!key || process.env.COPILOT_PROVIDER === "mock") return null;
  if (rateLimited(opts.actor.id)) return null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), Math.min(opts.timeoutMs ?? TIMEOUT_MS, TIMEOUT_MS));
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST", signal: ctl.signal, headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: process.env.COPILOT_MODEL ?? "claude-sonnet-5-5", max_tokens: Math.min(opts.maxTokens ?? 400, MAX_TOKENS_CAP),
        system: `${opts.system} Never diagnose. Never recommend a drug or a dose. Never write a clinical assessment. Use only the facts given. Do not use em dashes.`,
        messages: [{ role: "user", content: scrubText(opts.prompt).slice(0, 6000) }],
      }),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { content?: { type: string; text?: string }[] };
    const text = (body.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("\n").replace(/\s*\u2014\s*/g, ", ").trim();
    return text ? { text, mode: "ai" } : null;
  } catch { return null; }
  finally {
    clearTimeout(timer);
    try { await audit(getDb(), opts.actor, "ai_use", "ai_feature", undefined, `feature=${opts.feature} model_call`); } catch { /* auditing must not break the feature */ }
  }
}

/** Records that a person used, accepted or rejected an AI draft. Fallback drafts are logged the same way, with mode=fallback. */
export async function logAiUse(actor: Actor, feature: AiFeature, outcome: "shown" | "accepted" | "rejected", mode: "ai" | "fallback", ref?: string) {
  await audit(getDb(), actor, outcome === "shown" ? "ai_use" : "ai_decision", "ai_feature", ref, `feature=${feature} ${outcome} mode=${mode}`);
}
