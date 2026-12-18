import { z } from "zod";
import { flags } from "@/modules/ai/flags";
import { runCopilot } from "@/modules/ai/orchestrator";
import { getActor } from "@/server/session";

const body = z.object({ messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(2000) })).min(1).max(20) });

// A small per-person limit so a stuck client cannot hammer the model provider. In memory: one server process.
const hits = new Map<string, number[]>();
const limited = (id: string) => { const now = Date.now(), recent = (hits.get(id) ?? []).filter((t) => now - t < 60_000); recent.push(now); hits.set(id, recent); return recent.length > 20; };

export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return Response.json({ error: "unauthenticated" }, { status: 401 });
  if (!flags.copilot()) return Response.json({ error: "disabled" }, { status: 404 });
  if (limited(actor.id)) return Response.json({ error: "Too many requests. Wait a minute." }, { status: 429 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 422 });

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(ctl) {
      const send = (o: unknown) => ctl.enqueue(enc.encode(JSON.stringify(o) + "\n"));
      let chain: Promise<void> = Promise.resolve(); // events are sent in order, and the stream closes only after the last one
      try {
        await runCopilot(actor, parsed.data.messages, (e) => {
          chain = chain.then(async () => {
            if (e.type !== "text") return send(e);
            for (let i = 0; i < e.text.length; i += 24) { send({ type: "text", text: e.text.slice(i, i + 24) }); await new Promise((r) => setTimeout(r, 12)); }
          });
        });
        await chain;
      } catch (err) {
        console.error("copilot failed:", err instanceof Error ? err.message : err);
        send({ type: "error", message: "The assistant hit an error. Nothing was changed." });
      }
      ctl.close();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" } });
}
