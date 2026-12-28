"use client";
import { useOptimistic, useTransition } from "react";
import { moveDealAction } from "@/data/actions";
import type { DashboardData } from "@/data/service";
import { TAB_COLORS, TAB_LABELS, type BoardTab } from "@/lib/board";
import { formatMoney } from "@/lib/money";
import { DEAL_STAGES, STAGE_LABELS, type DealStage, type Note, type Touchpoint } from "@/lib/types";
import { DealCard } from "./DealCard";

type D = DashboardData["deals"][number];

function useMove(deals: D[]) {
  const [, start] = useTransition();
  const [view, move] = useOptimistic(deals, (s, a: { id: string; stage: DealStage }) => s.map((d) => (d.id === a.id ? { ...d, stage: a.stage } : d)));
  const onMove = (id: string, stage: DealStage) => start(async () => { move({ id, stage }); await moveDealAction(id, stage); });
  return { view, onMove };
}

/** Kolomtotaal per valuta (geen omrekening op het bord zelf). */
const colTotal = (col: D[]) => {
  const by = new Map<string, number>();
  for (const d of col) if (d.value_cents) by.set(d.currency, (by.get(d.currency) ?? 0) + d.value_cents);
  return [...by].map(([currency, cents]) => formatMoney({ cents, currency: currency as "SRD" })).join(" · ");
};

export function Kanban({ deals, today }: { deals: D[]; today: string }) {
  const { view, onMove } = useMove(deals);
  return (
    <div className="flex gap-3 overflow-x-auto pb-2 snap-x">
      {DEAL_STAGES.map((stage) => {
        const col = view.filter((d) => d.stage === stage);
        return (
          <section key={stage} data-testid={`kolom-${stage}`} aria-label={STAGE_LABELS[stage]}
            className="min-w-[280px] w-[280px] shrink-0 snap-start rounded-[20px] bg-black/[0.035] p-2"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { const id = e.dataTransfer.getData("text/plain"); if (id) onMove(id, stage); }}>
            <h2 className="px-2 pt-1.5 pb-0.5 text-[15px] font-semibold tracking-[-0.015em] flex items-center gap-2">
              <i className={`inline-block size-2 rounded-full ${TAB_COLORS[stage].dot}`} />{STAGE_LABELS[stage]}
              <span className="ml-auto text-[13px] font-normal text-muted tabular-nums">{col.length}</span>
            </h2>
            {colTotal(col) && <p className="px-2 pb-2 text-xs text-muted tabular-nums">{colTotal(col)}</p>}
            <div className="space-y-2">{col.map((d) => <DealCard key={d.id} deal={d} today={today} onMove={onMove} />)}</div>
          </section>
        );
      })}
    </div>
  );
}

/** Eén tab als raster van kaarten (bv. Wacht op reactie, oudste wachttijd eerst). */
export function DealGrid({ deals, today, tab }: { deals: D[]; today: string; tab: Exclude<BoardTab, "bord"> }) {
  const { view, onMove } = useMove(deals);
  if (view.length === 0) return <p className="card text-sm text-muted" data-testid="tab-leeg">Niets in “{TAB_LABELS[tab]}”.</p>;
  return (
    <section data-testid={`tablijst-${tab}`} aria-label={TAB_LABELS[tab]} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {view.map((d) => <DealCard key={d.id} deal={d} today={today} onMove={onMove} />)}
    </section>
  );
}

/** Eén kaart bovenaan geopend (vanuit de werkvoorraad of dagbriefing op Vandaag). */
export function FocusCard({ deal, today, history, notes }: { deal: D; today: string; history: Touchpoint[]; notes: Note[] }) {
  const { view, onMove } = useMove([deal]);
  return <div className="min-w-0">{view.map((d) => <DealCard key={d.id} deal={d} today={today} onMove={onMove} focused history={history} notes={notes} />)}</div>;
}
