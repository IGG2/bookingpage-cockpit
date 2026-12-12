"use client";
import { useSyncExternalStore } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export type ChartRow = { label: string; verwacht: number; ontvangen: number };

const DARK_QUERY = "(prefers-color-scheme: dark)";
function subscribe(cb: () => void) {
  const mq = window.matchMedia(DARK_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
/** Volgt de systeeminstelling live; recharts tekent SVG-attributen, dus CSS-variabelen alleen zijn niet genoeg. */
function useDark() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(DARK_QUERY).matches, () => false);
}

const LIGHT = { grid: "#e5e5ea", tick: "#6e6e73", expected: "#d1d1d6", received: "#0071e3", tooltip: "#ffffff", text: "#1d1d1f" };
const DARK = { grid: "#38383a", tick: "#98989d", expected: "#48484a", received: "#0a84ff", tooltip: "#2c2c2e", text: "#f5f5f7" };

export function IncomeChart({ rows, currency }: { rows: ChartRow[]; currency: string }) {
  const c = useDark() ? DARK : LIGHT;
  const fmt = (v: number) => `${currency} ${Math.round(v).toLocaleString("nl-NL")}`;
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ left: 8, right: 8 }}>
          <CartesianGrid vertical={false} stroke={c.grid} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: c.tick }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 11, fill: c.tick }} axisLine={false} tickLine={false} width={70} tickFormatter={(v) => Math.round(v).toLocaleString("nl-NL")} />
          <Tooltip formatter={(v) => fmt(Number(v))} cursor={{ fill: c.grid, opacity: 0.4 }}
            contentStyle={{ background: c.tooltip, border: "none", borderRadius: 12, color: c.text, boxShadow: "0 4px 16px rgb(0 0 0 / 0.18)" }} />
          <Legend wrapperStyle={{ fontSize: 12, color: c.tick }} />
          <Bar dataKey="verwacht" name="Verwacht" fill={c.expected} radius={[6, 6, 0, 0]} />
          <Bar dataKey="ontvangen" name="Ontvangen" fill={c.received} radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
