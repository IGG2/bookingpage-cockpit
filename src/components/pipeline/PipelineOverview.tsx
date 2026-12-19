import Link from "next/link";
import type { DashboardData } from "@/data/service";
import { BOARD_TABS, SEGMENTS, SEGMENT_LABELS, TAB_COLORS, TAB_LABELS, tabCounts, type BoardTab, type Segment } from "@/lib/board";
import { formatMoney, latestRate, sumMoney } from "@/lib/money";
import { reminderReady } from "@/lib/sales-command";
import { localDay } from "@/lib/today";
import { DEAL_STAGES, STAGE_LABELS } from "@/lib/types";

type D = DashboardData["deals"][number];
const toBoard = (d: D) => ({ stage: d.stage, wait: d.wait, outstanding_cents: d.money.outstanding.cents, received_cents: d.money.received.cents, contact_booking_system: d.contact_booking_system });

/** Kerncijfers, conversiebalk, segmentschakelaar en tabs (met kleur en aantal) boven het bord. */
export function PipelineOverview({ deals, allDeals, rates, tab, segment, showSegments, href }: {
  deals: D[]; allDeals: D[]; rates: DashboardData["rates"]; tab: BoardTab; segment: Segment; showSegments: boolean;
  href: (patch: { tab?: BoardTab; systeem?: Segment }) => string;
}) {
  const rate = latestRate(rates, new Date());
  const open = deals.filter((d) => d.stage !== "gewonnen" && d.stage !== "verloren");
  const srd = (items: { cents: number; currency: "SRD" | "USD" }[]) => {
    const s = sumMoney(items, "SRD", rate);
    return s.total ? formatMoney(s.total) : Object.entries(s.perCurrency).filter(([, v]) => v).map(([c, v]) => formatMoney({ cents: v, currency: c as "SRD" })).join(" + ") || "SRD 0";
  };
  const waiting = deals.filter((d) => d.wait);
  const due = deals.filter((d) => reminderReady(d,localDay(new Date())));
  const won = deals.filter((d) => d.stage === "gewonnen").length, lost = deals.filter((d) => d.stage === "verloren").length;
  const kpis = [
    { id: "kpi-open", label: "Open pipeline", value: srd(open.map((d) => ({ cents: d.value_cents, currency: d.currency }))), sub: `${open.length} deals` },
    { id: "kpi-wacht", label: "Wacht op reactie", value: String(waiting.length), sub: due.length ? `${due.length} herinnering${due.length > 1 ? "en" : ""} klaar` : "geen herinneringen", hot: due.length > 0 },
    { id: "kpi-aanbetaald", label: "Aanbetalingen ontvangen", value: srd(deals.map((d) => d.money.deposit)), sub: "via deals en projecten" },
    { id: "kpi-saldo", label: "Openstaand saldo", value: srd(deals.filter((d) => d.money.received.cents > 0 || d.stage === "gewonnen").map((d) => d.money.outstanding)), sub: "na aanbetaling / gewonnen" },
    { id: "kpi-conversie", label: "Conversie", value: won + lost ? `${Math.round((won / (won + lost)) * 100)}%` : "–", sub: `${won} gewonnen · ${lost} verloren` },
  ];
  const { counts } = tabCounts(deals.map(toBoard));
  const funnel = DEAL_STAGES.filter((s) => s !== "verloren").map((s) => ({ s, n: deals.filter((d) => d.stage === s).length }));
  const total = funnel.reduce((a, b) => a + b.n, 0);

  return (
    <div className="space-y-5">
      <section className="card grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-y-4 p-0 py-4 xl:divide-x xl:divide-line" aria-label="Kerncijfers pipeline">
        {kpis.map((k) => (
          <div key={k.id} data-testid={k.id} className="min-w-0 px-3 sm:px-4 xl:px-5">
            <div className="text-[13px] text-muted">{k.label}</div>
            <div data-testid="kpi-waarde" className={`mt-0.5 font-[family-name:var(--font-display)] text-[clamp(1.125rem,2vw,1.5rem)] font-semibold tracking-[-0.022em] tabular-nums [overflow-wrap:anywhere] ${k.hot ? "text-[#c25e00]" : ""}`}>{k.value}</div>
            <div className={`text-xs ${k.hot ? "font-medium text-[#c25e00]" : "text-muted"}`}>{k.sub}</div>
          </div>
        ))}
      </section>

      {total > 0 && (
        <section aria-label="Conversiebalk" className="space-y-1">
          <div className="flex h-2 gap-[2px] rounded-full overflow-hidden bg-line">
            {funnel.filter((f) => f.n).map((f) => (
              <Link key={f.s} href={href({ tab: f.s })} title={`${STAGE_LABELS[f.s]}: ${f.n}`} aria-label={`${STAGE_LABELS[f.s]}: ${f.n}`}
                className={`${TAB_COLORS[f.s].dot} hover:opacity-80`} style={{ width: `${(f.n / total) * 100}%` }} />
            ))}
          </div>
          <p className="pt-1 text-xs text-muted flex flex-wrap gap-x-4 gap-y-1">
            {funnel.map((f) => <span key={f.s} className="inline-flex items-center gap-1"><i className={`inline-block size-2 rounded-full ${TAB_COLORS[f.s].dot}`} />{STAGE_LABELS[f.s]} {f.n}</span>)}
          </p>
        </section>
      )}

      {showSegments && <nav className="segmented" aria-label="Segment boekingssysteem">
        {SEGMENTS.map((s) => (
          <Link key={s} href={href({ systeem: s === "alle" ? undefined : s })} data-testid={`segment-${s}`}
            aria-current={segment === s ? "page" : undefined}
            className="segment">
            {SEGMENT_LABELS[s]} <span className="text-muted tabular-nums">{s === "alle" ? allDeals.length : allDeals.filter((d) => (s === "onbekend" ? d.contact_booking_system === null : d.contact_booking_system === s)).length}</span>
          </Link>
        ))}
      </nav>}

      <nav className="segmented w-full md:w-auto" role="tablist" aria-label="Pipeline-weergave">
        {BOARD_TABS.map((t) => (
          <Link key={t} href={href({ tab: t === "bord" ? undefined : t })} role="tab" aria-selected={tab === t} data-testid={`tab-${t}`}
            className="segment">
            {t !== "bord" && <i className={`inline-block size-2 rounded-full ${TAB_COLORS[t].dot}`} />}
            {TAB_LABELS[t]}
            <span className="text-muted tabular-nums">{counts[t]}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
