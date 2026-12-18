"use client";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const axis = { fontSize: 12, fill: "var(--text-muted)" };

/** Loaded on demand so the chart library stays out of the first page load. */
export function WeekChart({ data }: { data: { label: string; count: number }[] }) {
  return (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tick={axis} tickLine={false} axisLine={false} />
                <Tooltip cursor={{ fill: "var(--overlay)" }} contentStyle={{ background: "var(--raised)", border: "1px solid var(--border)", borderRadius: 12, color: "var(--text)" }} />
                <Bar dataKey="count" name="Appointments" radius={[6, 6, 0, 0]} animationDuration={700}>
                  {data.map((d, i) => <Cell key={d.label + i} fill={i === 0 ? "var(--primary)" : "var(--progress)"} fillOpacity={i === 0 ? 1 : 0.55} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
  );
}
