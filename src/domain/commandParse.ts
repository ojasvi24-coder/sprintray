export interface Command { summary: string; href: string; needs?: string }

const STOP = new Set(["a", "an", "the", "for", "with", "to", "please", "appointment", "appt", "visit", "patient", "book", "schedule", "make", "new", "add", "my"]);

/**
 * Turns a typed sentence into one proposed action. Fixed rules, not a language model, so it is predictable and works offline.
 * It only ever proposes a page to open; the person confirms, and the page does the real work with its own checks.
 */
export function parseCommand(input: string): Command | null {
  const t = input.trim().toLowerCase();
  if (t.split(/\s+/).length < 2) return null;
  if (/\b(book|schedule|make|add|set up)\b/.test(t) && /\b(appointment|appt|visit|cleaning|exam|crown|checkup)\b|\bfor\b/.test(t)) {
    const name = t.split(/\s+/).filter((w) => !STOP.has(w) && !/^(cleaning|exam|crown|checkup|tomorrow|today|monday|tuesday|wednesday|thursday|friday|am|pm|at|on|\d.*)$/.test(w)).join(" ").trim();
    return { summary: name ? `Open the booking form and search for "${name}"` : "Open the booking form", href: name ? `/schedule/new?q=${encodeURIComponent(name)}` : "/schedule/new", needs: "schedule.write" };
  }
  if (/\b(denied|rejected|denial)\b/.test(t) && /claim/.test(t)) return { summary: "Show denied claims", href: "/claims?status=rejected", needs: "billing.read" };
  if (/\b(unsent|draft|not sent)\b/.test(t) && /claim/.test(t)) return { summary: "Show claims not yet sent", href: "/claims?status=draft", needs: "billing.read" };
  if (/\b(aging|overdue|unpaid|owe|balances?)\b/.test(t)) return { summary: "Open the aging report", href: "/billing/aging", needs: "billing.read" };
  if (/\brecalls?\b/.test(t)) return { summary: "Open the recall list", href: "/schedule/recalls", needs: "schedule.write" };
  if (/\b(open slots|gaps?|empty slots|fill)\b/.test(t)) return { summary: "Open the schedule and its slot filler", href: "/schedule", needs: "schedule.write" };
  if (/\b(lab|print|printer|cases?)\b/.test(t)) return { summary: "Open the case pipeline", href: "/cases", needs: "case.read" };
  if (/\b(inbox|portal|requests?)\b/.test(t)) return { summary: "Open the portal inbox", href: "/inbox" };
  return null;
}
