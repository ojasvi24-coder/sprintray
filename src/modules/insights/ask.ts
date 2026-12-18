import { METRICS, type MetricDef } from "./metrics";

/**
 * "Ask your data" maps a question to one predefined metric by keyword. It never builds a query
 * from text, so there is no model-written SQL anywhere in this feature.
 */
export function matchMetric(question: string): MetricDef | null {
  const q = question.toLowerCase();
  let best: { m: MetricDef; score: number } | null = null;
  for (const m of METRICS) {
    const score = m.keywords.reduce((n, k) => n + (new RegExp(`(^|[^a-z])${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(q) ? 1 : 0), 0);
    if (score > 0 && (!best || score > best.score)) best = { m, score };
  }
  return best?.m ?? null;
}
export const SUPPORTED_QUESTIONS = METRICS.map((m) => m.question);
