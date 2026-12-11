import Link from "next/link";
import { getRepo } from "@/data";
import { getDashboardData } from "@/data/service";
import { Amount } from "@/components/finance/Amount";
import { AddPayment, AddSubscription, FxRateForm, MarkReceived, SubStatusButtons } from "@/components/finance/FinanceForms";
import { IncomeChart } from "@/components/finance/IncomeChart";
import { monthPeriods } from "@/lib/finance";
import { projectedIncome, realizedIncome } from "@/lib/forecast";
import { formatMoney, latestRate, type MoneySum } from "@/lib/money";
import { mrr } from "@/lib/mrr";
import { localDay } from "@/lib/today";
import type { Currency } from "@/lib/types";

export const dynamic = "force-dynamic";

const inTarget = (s: MoneySum, to: Currency) => (s.total?.cents ?? s.perCurrency[to]) / 100;

export default async function FinancienPage({ searchParams }: { searchParams: Promise<{ valuta?: string }> }) {
  const to: Currency = (await searchParams).valuta === "USD" ? "USD" : "SRD";
  const now = new Date();
  const today = localDay(now);
  const data = await getDashboardData(await getRepo());
  const rate = latestRate(data.rates, now);
  const months = monthPeriods(now, 6, 3);
  const cur = months.find((m) => m.current)!;

  const realizedNow = realizedIncome(data.payments, cur.period, to, rate);
  const projectedNow = projectedIncome({ deals: data.deals, payments: data.payments, subs: data.subs, period: cur.period, to, rate });
  const mrrNow = mrr(data.subs, now, to, rate);
  const mixed = !rate && [...data.payments, ...data.subs, ...data.deals.map((d) => ({ currency: d.currency }))].some((x) => x.currency !== to);

  const rows = months.map((m) => ({
    label: m.label,
    ontvangen: inTarget(realizedIncome(data.payments, m.period, to, rate), to),
    verwacht: m.period.end < new Date(today) ? 0 : inTarget(projectedIncome({ deals: data.deals, payments: data.payments, subs: data.subs, period: m.period, to, rate }), to),
  }));
  const open = data.payments.filter((p) => p.status === "verwacht").sort((a, b) => a.date.localeCompare(b.date));
  const projects = data.projects.map((p) => ({ id: p.id, name: p.name }));
  const pName = new Map(data.projects.map((p) => [p.id, p.name]));

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Financiën</h1>
        <div className="flex items-center gap-2">
          <div className="flex rounded-xl border border-line overflow-hidden text-sm" role="group" aria-label="Rapportagevaluta">
            {(["SRD", "USD"] as const).map((c) => (
              <Link key={c} href={`/financien?valuta=${c}`} className={`px-3 py-1.5 ${to === c ? "bg-navy text-white" : "bg-card"}`}>{c}</Link>
            ))}
          </div>
          <AddPayment today={today} projects={projects} />
        </div>
      </header>

      {mixed && (
        <p className="card border-gold! bg-gold-soft! text-sm">Stel een wisselkoers in om alles in één totaal te zien. Tot die tijd staan bedragen per valuta.</p>
      )}

      <section className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="card" data-testid="ontvangen-maand"><div className="text-xs text-muted">Ontvangen deze maand</div><Amount sum={realizedNow} to={to} /></div>
        <div className="card" data-testid="verwacht-maand"><div className="text-xs text-muted">Verwacht deze maand</div><Amount sum={projectedNow} to={to} /></div>
        <div className="card" data-testid="mrr"><div className="text-xs text-muted">Vaste inkomsten per maand (MRR)</div><Amount sum={mrrNow} to={to} /></div>
        <div className="card"><FxRateForm today={today} current={rate} /></div>
      </section>

      <section className="card">
        <h2 className="card-title">Verwacht vs. ontvangen <span className="text-muted font-normal">{to}{mixed ? " · alleen bedragen in " + to : ""}</span></h2>
        <IncomeChart rows={rows} currency={to} />
      </section>

      <div className="grid md:grid-cols-2 gap-3">
        <section className="card">
          <h2 className="card-title">Openstaande betalingen</h2>
          {open.length === 0 ? <p className="text-sm text-muted">Geen openstaande betalingen.</p> : (
            <ul className="divide-y divide-line text-sm">
              {open.map((p) => (
                <li key={p.id} className="py-2 flex items-center justify-between gap-2">
                  <span>{formatMoney({ cents: p.amount_cents, currency: p.currency })} · {p.type}{p.project_id && ` · ${pName.get(p.project_id)}`}
                    <span className={p.date < today ? "text-danger" : "text-muted"}> · {p.date}</span></span>
                  <MarkReceived id={p.id} />
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card">
          <h2 className="card-title">Abonnementen <AddSubscription today={today} projects={projects} /></h2>
          {data.subs.length === 0 ? <p className="text-sm text-muted">Nog geen abonnementen. Tip: maak hosting + onderhoud standaard in elk pakket.</p> : (
            <ul className="divide-y divide-line text-sm">
              {data.subs.map((s) => (
                <li key={s.id} className="py-2 flex items-center justify-between gap-2">
                  <span>{s.plan}{s.project_id && ` · ${pName.get(s.project_id)}`} · {formatMoney({ cents: s.amount_cents, currency: s.currency })}/mnd
                    <span className="text-muted"> · vanaf {s.start_date}{s.status !== "actief" && ` · ${s.status}`}</span></span>
                  <SubStatusButtons id={s.id} plan={s.plan} status={s.status} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
