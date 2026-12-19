"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useMemo, useState } from "react";
import { patientListEmpty } from "@/lib/emptyList";

interface Row { id: string; name: string; age: number; openCases: number }

export function PatientList({ rows }: { rows: Row[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const shown = useMemo(() => { const t = q.trim().toLowerCase(); return t ? rows.filter((r) => r.name.toLowerCase().includes(t)) : rows; }, [q, rows]);
  return (
    <div className="mt-5">
      <label className="sr-only" htmlFor="pf">Filter patients</label>
      <input
        id="pf" autoFocus value={q} placeholder="Filter by name" onChange={(e) => { setQ(e.target.value); setActive(0); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, shown.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          if (e.key === "Enter" && shown[active]) router.push(`/patients/${shown[active].id}`);
        }}
        className="w-full min-h-11 rounded-sm border border-line bg-raised px-3 outline-none focus:border-link"
      />
      <ul className="mt-3 divide-y divide-line rounded-md border border-line bg-raised">
        {shown.map((r, i) => (
          <li key={r.id}>
            <Link href={`/patients/${r.id}`} onMouseEnter={() => setActive(i)} className={`flex items-center justify-between gap-3 px-4 min-h-14 transition-colors duration-150 ${i === active ? "bg-overlay" : ""}`}>
              <span className="font-medium">{r.name}</span>
              <span className="text-sm text-muted">{r.age} y{r.openCases > 0 && <span className="ml-3 text-progress">{r.openCases} open case{r.openCases > 1 ? "s" : ""}</span>}</span>
            </Link>
          </li>
        ))}
        {shown.length === 0 && (() => {
          const e = patientListEmpty(q, rows.length);
          return <li className="px-4 py-6 text-muted">{e.text} {e.clearable ? <button type="button" className="underline" onClick={() => setQ("")}>Clear the filter</button> : rows.length === 0 ? <Link className="underline" href="/patients/new">Add a patient</Link> : null}</li>;
        })()}
      </ul>
    </div>
  );
}
