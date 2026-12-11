"use client";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export type ChartRow = { label: string; verwacht: number; ontvangen: number };

export function IncomeChart({ rows, currency }: { rows: ChartRow[]; currency: string }) {
  const fmt = (v: number) => `${currency} ${Math.round(v).toLocaleString("nl-NL")}`;
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ left: 8, right: 8 }}>
          <CartesianGrid vertical={false} stroke="#e3e7ef" />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#6b7489" }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 11, fill: "#6b7489" }} axisLine={false} tickLine={false} width={70} tickFormatter={(v) => Math.round(v).toLocaleString("nl-NL")} />
          <Tooltip formatter={(v) => fmt(Number(v))} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="verwacht" name="Verwacht" fill="#d9a441" radius={[6, 6, 0, 0]} />
          <Bar dataKey="ontvangen" name="Ontvangen" fill="#0f1b3d" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
