// Periodontal probing, six sites per tooth: distobuccal, buccal, mesiobuccal, distolingual, lingual, mesiolingual.
export const SITES = ["DB", "B", "MB", "DL", "L", "ML"] as const;
export const MAX_DEPTH = 15;
/** Pockets of 5 mm or more are flagged. A common clinical cut point, shown as a chart aid and not a diagnosis. */
export const DEEP_MM = 5;

export function parseDepths(s: string): (number | null)[] {
  const parts = s.split(",");
  return SITES.map((_, i) => { const v = parts[i]?.trim(); if (!v) return null; const n = Number(v); return Number.isInteger(n) && n >= 0 && n <= MAX_DEPTH ? n : null; });
}
export const formatDepths = (d: (number | null)[]) => SITES.map((_, i) => (d[i] ?? "")).join(",");

export function perioSummary(rows: { depths: string; bleeding: number }[]) {
  let sites = 0, deep = 0, bleeding = 0, teeth = 0;
  for (const r of rows) {
    const d = parseDepths(r.depths);
    if (d.some((x) => x !== null)) teeth++;
    for (const x of d) if (x !== null) { sites++; if (x >= DEEP_MM) deep++; }
    bleeding += r.bleeding;
  }
  return { teeth, sites, deep, bleeding, bleedingPct: sites ? Math.round((bleeding / sites) * 100) : 0 };
}
