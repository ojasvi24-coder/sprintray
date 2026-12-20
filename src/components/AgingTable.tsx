"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { BUCKETS, type Bucket } from "@/domain/aging";
import { usd } from "@/domain/money";
import { EmptyState, btnSecondary } from "./ui";

export interface AgingRow { patientId: string; patient: string; "0-30": number; "31-60": number; "61-90": number; "90+": number; total: number }
type SortKey = "patient" | Bucket | "total";
const field = "min-h-11 rounded-sm border border-line bg-raised px-3 text-sm";

/** A CSV cell that a spreadsheet cannot mistake for a formula. */
const cell = (v: string | number) => { const s = String(v); return /^[=+\-@\t\r]/.test(s) ? `'${s}` : /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

export function AgingTable({ rows }: { rows: AgingRow[] }) {
  const [q, setQ] = useState("");
  const [bucket, setBucket] = useState<"all" | Bucket>("all");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "total", dir: -1 });

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = rows.filter((r) => (!needle || r.patient.toLowerCase().includes(needle)) && (bucket === "all" || r[bucket] > 0));
    return list.sort((a, b) => (sort.key === "patient" ? a.patient.localeCompare(b.patient) : a[sort.key] - b[sort.key]) * sort.dir || a.patient.localeCompare(b.patient));
  }, [rows, q, bucket, sort]);

  const totals = useMemo(() => shown.reduce((t, r) => ({ "0-30": t["0-30"] + r["0-30"], "31-60": t["31-60"] + r["31-60"], "61-90": t["61-90"] + r["61-90"], "90+": t["90+"] + r["90+"], total: t.total + r.total }), { "0-30": 0, "31-60": 0, "61-90": 0, "90+": 0, total: 0 }), [shown]);

  const toggle = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: (s.dir * -1) as 1 | -1 } : { key, dir: key === "patient" ? 1 : -1 }));
  const aria = (key: SortKey) => (sort.key === key ? (sort.dir === 1 ? "ascending" : "descending") : "none");
  const arrow = (key: SortKey) => (sort.key === key ? (sort.dir === 1 ? " ▲" : " ▼") : "");

  const exportCsv = () => {
    const head = ["Patient", ...BUCKETS.map((b) => `${b} days`), "Total"];
    const lines = [head, ...shown.map((r) => [r.patient, ...BUCKETS.map((b) => (r[b] / 100).toFixed(2)), (r.total / 100).toFixed(2)]), ["All shown", ...BUCKETS.map((b) => (totals[b] / 100).toFixed(2)), (totals.total / 100).toFixed(2)]];
    const url = URL.createObjectURL(new Blob([lines.map((l) => l.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = "aging-report.csv"; a.click(); URL.revokeObjectURL(url);
  };

  const th = (key: SortKey, label: string, right = true) => (
    <th scope="col" aria-sort={aria(key)} className={`p-3 ${right ? "text-right" : ""}`}>
      <button type="button" onClick={() => toggle(key)} className="min-h-9 font-normal hover:text-fg">{label}<span aria-hidden>{arrow(key)}</span></button>
    </th>
  );

  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm text-muted">Search patients<input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name" className={`${field} mt-1 block w-56`} /></label>
        <label className="text-sm text-muted">Age bucket
          <select value={bucket} onChange={(e) => setBucket(e.target.value as "all" | Bucket)} className={`${field} mt-1 block`}>
            <option value="all">All buckets</option>{BUCKETS.map((b) => <option key={b} value={b}>{b} days</option>)}
          </select>
        </label>
        <button type="button" onClick={exportCsv} className={btnSecondary} disabled={shown.length === 0}>Export CSV</button>
        <p role="status" className="ml-auto text-sm text-muted">{shown.length} of {rows.length} patients, {usd(totals.total)} owed</p>
      </div>
      {shown.length === 0 ? <EmptyState>No patients match. Clear the search or pick another bucket.</EmptyState> : (
        <div className="overflow-x-auto rounded-md border border-line bg-surface">
          <table className="w-full min-w-[640px] text-sm">
            <caption className="sr-only">Open balances by age in days. Column headings sort the table.</caption>
            <thead><tr className="text-left text-muted">{th("patient", "Patient", false)}{BUCKETS.map((b) => th(b, `${b} days`))}{th("total", "Total")}</tr></thead>
            <tbody className="divide-y divide-line">
              {shown.map((r) => (
                <tr key={r.patientId}>
                  <th scope="row" className="p-3 text-left font-medium"><Link className="underline-offset-2 hover:underline" href={`/patients/${r.patientId}`}>{r.patient}</Link></th>
                  {BUCKETS.map((b) => <td key={b} className={`p-3 text-right tabular-nums ${b === "90+" && r[b] > 0 ? "font-medium text-danger" : ""}`}>{r[b] ? usd(r[b]) : "-"}</td>)}
                  <td className="p-3 text-right font-medium tabular-nums">{usd(r.total)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr className="border-t border-line font-medium"><th scope="row" className="p-3 text-left">{shown.length === rows.length ? "All patients" : "Shown patients"}</th>{BUCKETS.map((b) => <td key={b} className="p-3 text-right tabular-nums">{usd(totals[b])}</td>)}<td className="p-3 text-right tabular-nums">{usd(totals.total)}</td></tr></tfoot>
          </table>
        </div>
      )}
    </>
  );
}
