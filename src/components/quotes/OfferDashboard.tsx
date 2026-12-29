import Link from "next/link";
import type { OfferData } from "@/data/offers";
import { formatMoney } from "@/lib/money";
import { quoteTotals, type SentOffer } from "@/lib/offers";
import { CURRENCIES } from "@/lib/types";

export function OfferDashboard({ rows, income }: { rows: SentOffer[]; income: OfferData["income"] }) {
  const currencies = CURRENCIES.filter(currency => rows.some(row => row.currency === currency));
  if (!currencies.length) currencies.push("SRD");
  const sources = income.filter(row => row.oneTime || row.recurring || row.mrr || currencies.includes(row.currency));

  return <section className="grid min-w-0 gap-3 lg:grid-cols-2" aria-label="Inkomsten en offertewaarde">
    <div className="card min-w-0 space-y-4">
      <h2 className="card-title mb-0 flex-wrap gap-x-2 gap-y-1">Offertewaarde <span className="text-xs font-normal text-muted">Open en akkoord in de selectie</span></h2>
      {currencies.map(currency => {
        const accepted = quoteTotals(rows, currency, "akkoord");
        const open = quoteTotals(rows, currency, "open");
        return <div key={currency} className="grid min-w-0 grid-cols-2 gap-4 max-[420px]:gap-2">
          {(["setup", "monthly"] as const).map(field => {
            const total = accepted[field] + open[field];
            return <div key={field} className="min-w-0 space-y-1">
              <h3 className="text-sm text-muted">{field === "setup" ? "Eenmalig" : "Per maand"}</h3>
              <p className="text-base font-semibold tracking-tight tabular-nums [overflow-wrap:anywhere] min-[390px]:text-xl sm:text-2xl">
                {formatMoney({ currency, cents: total })}
              </p>
              <div aria-hidden className={`my-3 h-1.5 overflow-hidden rounded-full ${total ? "bg-accent/40" : "bg-fill"}`}>
                <div className="h-full bg-ok" style={{ width: total ? `${100 * accepted[field] / total}%` : 0 }} />
              </div>
              {[[accepted[field], "Akkoord"], [open[field], "In afwachting"]].map(([cents, label]) =>
                <p key={label} className="flex flex-wrap items-center justify-between gap-x-2 text-xs text-muted">
                  <span><span aria-hidden className={`mr-1 inline-block size-2 rounded-full ${label === "Akkoord" ? "bg-ok" : "bg-accent/40"}`} />{label}</span>
                  <span className="font-medium text-ink tabular-nums">{formatMoney({ cents: Number(cents), currency })}</span>
                </p>)}
            </div>;
          })}
        </div>;
      })}
    </div>
    <div className="card min-w-0 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="card-title mb-0">Inkomsten</h2>
        <Link href="/financien" className="text-sm text-accent">Financiën →</Link>
      </div>
      <p className="text-xs text-muted">Alle deals met verstuurde offertes · sinds de start</p>
      {sources.map(row => <dl key={row.currency} className="divide-y divide-line text-sm">
        {([["Eenmalig ontvangen", row.oneTime], ["Abonnementen ontvangen", row.recurring], ["Actief per maand (MRR)", row.mrr]] as const)
          .map(([label, cents]) => <div key={label} className="flex flex-wrap justify-between gap-x-3 py-2.5">
            <dt>{label}</dt><dd className="font-semibold tabular-nums">{formatMoney({ cents, currency: row.currency })}</dd>
          </div>)}
      </dl>)}
    </div>
  </section>;
}
