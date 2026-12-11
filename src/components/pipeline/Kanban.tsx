"use client";
import { useOptimistic, useTransition } from "react";
import { moveDealAction } from "@/data/actions";
import type { DashboardData } from "@/data/service";
import { DEAL_STAGES, STAGE_LABELS, type DealStage } from "@/lib/types";
import { DealCard } from "./DealCard";

type D = DashboardData["deals"][number];

export function Kanban({ deals, today }: { deals: D[]; today: string }) {
  const [, start] = useTransition();
  const [view, move] = useOptimistic(deals, (s, a: { id: string; stage: DealStage }) => s.map((d) => (d.id === a.id ? { ...d, stage: a.stage } : d)));
  const onMove = (id: string, stage: DealStage) => start(async () => { move({ id, stage }); await moveDealAction(id, stage); });

  return (
    <div className="flex gap-3 overflow-x-auto pb-2 snap-x">
      {DEAL_STAGES.map((stage) => {
        const col = view.filter((d) => d.stage === stage);
        return (
          <section key={stage} data-testid={`kolom-${stage}`} aria-label={STAGE_LABELS[stage]}
            className="min-w-[260px] w-[260px] shrink-0 snap-start bg-white/50 rounded-2xl p-2"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { const id = e.dataTransfer.getData("text/plain"); if (id) onMove(id, stage); }}>
            <h2 className="px-2 py-1 text-sm font-medium flex justify-between">{STAGE_LABELS[stage]}<span className="text-muted">{col.length}</span></h2>
            <div className="space-y-2">{col.map((d) => <DealCard key={d.id} deal={d} today={today} onMove={onMove} />)}</div>
          </section>
        );
      })}
    </div>
  );
}
