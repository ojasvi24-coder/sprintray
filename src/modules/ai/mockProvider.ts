import type { CopilotProvider, ProviderContext } from "./provider";

/**
 * Demo mode: a deterministic keyword router, not a model. Same input, same tool calls, same text.
 * It exists so the whole copilot (tools, permissions, approval cards, audit) runs with no API key.
 */
const NOT_NAMES = new Set(["Today", "Tomorrow", "Show", "Draft", "Summarize", "Find", "Search", "Who", "What", "When", "How", "Which", "Please", "Send", "Text", "Remind", "Write", "List", "Book", "Propose", "Open", "Can", "Could", "The", "Case", "Cases", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]);
const names = (m: string) => [...m.matchAll(/\b[A-Z][a-z]{2,}\b/g)].map((x) => x[0]).filter((w) => !NOT_NAMES.has(w));
const day = (m: string) => m.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0] ?? (/tomorrow/i.test(m) ? "tomorrow" : "today");
const list = (rows: string[]) => rows.map((r) => `- ${r}`).join("\n");

type Out = Awaited<ReturnType<ProviderContext["call"]>>;
const denied = (o: Out) => (o.denied ? "Your role cannot do that, so I did not run it. Ask someone with access, or use a screen you can open." : null);

async function findPatient(ctx: ProviderContext, m: string) {
  const ns = names(m);
  if (ns.length === 0) return null;
  const o = await ctx.call("search_patients", { query: ns[ns.length - 1] });
  const people = ((o.data as { patients?: { id: string; name: string }[] }).patients ?? []);
  return people.find((p) => ns.some((n) => p.name.startsWith(n))) ?? people[0] ?? null;
}

export const mockProvider: CopilotProvider = {
  id: "mock-keyword-router", mode: "mock",
  async respond(ctx) {
    const m = ctx.history.filter((x) => x.role === "user").at(-1)?.content ?? "";

    if (/\b(gap|gaps|open slot|free slot|openings?|fill (the|my|tomorrow'?s|today'?s) |fill .{0,20}schedule)\b/i.test(m)) {
      const n = /\b(\d{2,3})\s*-?\s*min/i.exec(m);
      const minutes = n ? Math.min(240, Math.max(15, Math.round(Number(n[1]) / 15) * 15)) : 60;
      const o = await ctx.call("find_schedule_gaps", { day: day(m), minMinutes: minutes, when: m });
      if (denied(o)) return denied(o)!;
      type G = { room: string; from: string; to: string; minutes: number; operatoryId: string; providerId: string; startsAt: string };
      const d = o.data as { date: string; closed?: boolean; atMinute: number | null; gaps: G[]; nearest: (G & { date: string })[]; shorterAtThatTime: { room: string; minutes: number }[]; suggestions: { patientId: string; patient: string; reason: string }[] };
      if (d.closed) return `The office is closed on ${d.date}, so there are no gaps to fill.`;
      const at = d.atMinute != null ? `${((d.atMinute / 60 + 11) % 12) + 1 | 0}:${String(d.atMinute % 60).padStart(2, "0")} ${d.atMinute < 720 ? "AM" : "PM"}` : null;
      let text: string;
      if (d.gaps.length === 0) {
        text = `There is no open gap${at ? ` at ${at}` : ""} on ${d.date} that fits a ${minutes}-minute visit.`;
        if (d.shorterAtThatTime.length) text += ` ${d.shorterAtThatTime[0].room} is free then, but only for ${d.shorterAtThatTime[0].minutes} minutes. A shorter visit, such as an exam, would fit; say "${d.shorterAtThatTime[0].minutes} min" and I will look again.`;
        if (d.nearest.length) text += `\n\nNearest times that do fit a ${minutes}-minute visit:\n${list(d.nearest.map((g) => `${g.date}, ${g.from}, ${g.room}`))}`;
        else text += " Nothing in the next two weeks fits either.";
        return text;
      }
      text = `Open time on ${d.date} that fits a ${minutes}-minute visit${at ? ` at ${at}` : ""}:\n${list(d.gaps.map((g) => `${g.room}, ${g.from} to ${g.to} (${g.minutes} min)`))}`;
      if (d.suggestions.length) {
        text += `\n\nRecall patients who could fill it:\n${list(d.suggestions.map((s) => `${s.patient} (${s.reason})`))}`;
        const g = d.gaps[0], s = d.suggestions[0];
        const p = await ctx.call("propose_booking", { patientId: s.patientId, operatoryId: g.operatoryId, providerId: g.providerId, startsAt: g.startsAt, minutes, kind: "Cleaning and exam" });
        text += denied(p) ? `\n\n${denied(p)}` : (p.data as { error?: string }).error ? `\n\nI did not draft a booking: that time no longer fits.` : `\n\nI drafted one booking for you to approve below. Nothing is booked until you approve it.`;
      }
      return text;
    }
    if (/\b(schedule|appointments?|who('?s| is) coming|on the books)\b/i.test(m)) {
      const o = await ctx.call("todays_schedule", { day: day(m) });
      if (denied(o)) return denied(o)!;
      const d = o.data as { date: string; count: number; appointments: { time: string; patient: string; kind: string; room: string }[] };
      return `${d.count} appointments on ${d.date}.\n${list(d.appointments.slice(0, 12).map((a) => `${a.time}, ${a.patient}, ${a.kind} (${a.room})`))}${d.count > 12 ? `\n...and ${d.count - 12} more. Open the schedule for all of them.` : ""}`;
    }
    if (/\b(treatment plans?|unscheduled treatment|open plans?)\b/i.test(m)) {
      const o = await ctx.call("open_treatment_plans", {});
      if (denied(o)) return denied(o)!;
      const d = o.data as { items: { patient: string; item: string; tooth: string | null; status: string; fee: string }[] };
      return d.items.length ? `Open treatment items:\n${list(d.items.map((i) => `${i.patient}: ${i.item}${i.tooth ? ` (tooth ${i.tooth})` : ""}, ${i.status}, ${i.fee}`))}` : "No open treatment items.";
    }
    if (/\b(unsigned|not signed|unfinished notes?|notes? (to|i need to|need to) sign)\b/i.test(m)) {
      const o = await ctx.call("unsigned_notes", { limit: 8 });
      if (denied(o)) return denied(o)!;
      const d = o.data as { notes: { patient: string; author: string; written: string }[] };
      return d.notes.length ? `Notes waiting for a signature:\n${list(d.notes.map((n) => `${n.patient}, written ${n.written} by ${n.author}`))}` : "Every note is signed.";
    }
    if (/\b(denied|denials?|rejected claims?|appeals?)\b/i.test(m)) {
      const o = await ctx.call("denied_claims", { limit: 8 });
      if (denied(o)) return denied(o)!;
      const d = o.data as { claims: { patient: string; carrier: string; reason: string }[] };
      return d.claims.length ? `Denied claims:\n${list(d.claims.map((c) => `${c.patient} (${c.carrier}): ${c.reason}`))}\n\nOpen a claim to see the appeal draft. Nothing is sent without you.` : "No claims are denied right now.";
    }
    if (/\b(recalls?|overdue (cleaning|exam)|due for (a )?(cleaning|exam))\b/i.test(m)) {
      const o = await ctx.call("due_recalls", { limit: 8 });
      if (denied(o)) return denied(o)!;
      const d = o.data as { recalls: { patient: string; kind: string; due: string }[] };
      return d.recalls.length ? `Recalls due:\n${list(d.recalls.map((r) => `${r.patient}: ${r.kind}, due ${r.due}`))}` : "No recalls are due.";
    }
    if (/\b(briefing|brief me|start my day|daily summary)\b/i.test(m)) {
      const parts: string[] = [];
      const sched = await ctx.call("todays_schedule", { day: "today" });
      if (!denied(sched)) { const d = sched.data as { date: string; count: number }; parts.push(`${d.count} appointments on ${d.date}.`); }
      for (const [tool, label, pick] of [["unsigned_notes", "unsigned notes", (x: unknown) => (x as { notes: unknown[] }).notes.length], ["denied_claims", "denied claims", (x: unknown) => (x as { claims: unknown[] }).claims.length], ["due_recalls", "recalls due", (x: unknown) => (x as { recalls: unknown[] }).recalls.length], ["unpaid_balances", "patients with a balance", (x: unknown) => (x as { balances: unknown[] }).balances.length]] as const) {
        const o = await ctx.call(tool, {});
        if (!denied(o)) parts.push(`${pick(o.data)} ${label}.`);
      }
      return `Briefing for your role:\n${list(parts)}\n\nAsk about any line for the details. I only read here; I change nothing without your approval.`;
    }
    if (/\b(unpaid|balances?|owes?|owing|outstanding|collections?)\b/i.test(m)) {
      const o = await ctx.call("unpaid_balances", { limit: 8 });
      if (denied(o)) return denied(o)!;
      const d = o.data as { balances: { patient: string; owes: string }[] };
      return d.balances.length ? `Largest unpaid balances:\n${list(d.balances.map((b) => `${b.patient}: ${b.owes}`))}` : "No patients have an unpaid balance.";
    }
    if (/\b(timeline|summari[sz]e|history of)\b/i.test(m) && /\bcase\b/i.test(m)) {
      const list1 = await ctx.call("cases_and_printers", {});
      if (denied(list1)) return denied(list1)!;
      const cases = (list1.data as { cases: { id: string; patient: string }[] }).cases;
      const ns = names(m);
      const pick = cases.find((c) => ns.some((n) => c.patient.includes(n))) ?? cases[0];
      if (!pick) return "There are no cases in production to summarize.";
      const o = await ctx.call("summarize_case_timeline", { caseId: pick.id });
      const d = o.data as { case: string; stage: string; reprints: number; events: { at: string; event: string; reason: string | null }[] };
      return `${d.case}, now ${d.stage}${d.reprints ? `, reprinted ${d.reprints} time(s)` : ""}.\n${list(d.events.map((e) => `${e.at}: ${e.event}${e.reason ? ` (${e.reason})` : ""}`))}`;
    }
    if (/\b(case|cases|printer|printers|print queue|resin)\b/i.test(m)) {
      const o = await ctx.call("cases_and_printers", {});
      if (denied(o)) return denied(o)!;
      const d = o.data as { cases: { what: string; patient: string; stage: string }[]; printJobs: { kit: string; status: string }[]; note: string };
      return `Cases in production:\n${list(d.cases.map((c) => `${c.what} for ${c.patient}: ${c.stage}`))}\n\nPrint jobs: ${d.printJobs.length ? d.printJobs.map((j) => `${j.kit} (${j.status})`).join(", ") : "none active"}. ${d.note}`;
    }
    if (/\b(message|text|remind|reminder|email|draft)\b/i.test(m) && names(m).length) {
      const p = await findPatient(ctx, m);
      if (!p) return "I could not find that patient. Try the last name.";
      const purpose = /balance|owe/i.test(m) ? "balance" : /recall|cleaning|overdue/i.test(m) ? "recall" : "reminder";
      const o = await ctx.call("draft_patient_message", { patientId: p.id, purpose });
      if (denied(o)) return denied(o)!;
      return `Here is a draft for ${p.name}. It is simulated and will not be sent unless you approve it, and approving only records it in this demo:\n\n"${(o.data as { draft: string }).draft}"`;
    }
    if (/\b(policy|policies|hours|open on|cancel\w*|late|fee|parking|records|bring|insurance|payment|after (a )?(filling|crown|cleaning|appliance))\b/i.test(m)) {
      const o = await ctx.call("practice_policy", { question: m });
      const d = o.data as { found: boolean; passages: { source: string; text: string }[] };
      return d.found ? `${d.passages[0].text}\n\nSource: ${d.passages[0].source}.` : "I could not find that in the practice documents. Ask the practice manager.";
    }
    if (/\b(find|search|look up|patient)\b/i.test(m) && names(m).length) {
      const p = await findPatient(ctx, m);
      return p ? `Found ${p.name}. Open the record from the link below.` : "No patient matches that name.";
    }
    return "I can look up the schedule and gaps, patients, open treatment plans, unpaid balances, cases and printers, draft patient messages, summarize a case timeline and answer practice policy questions. I never diagnose, and anything that changes a record waits for your approval.";
  },
};
