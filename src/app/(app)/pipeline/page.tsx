import Link from "next/link";
import { getRepo } from "@/data";
import { getDashboardData } from "@/data/service";
import { DealGrid, FocusCard, Kanban } from "@/components/pipeline/Kanban";
import { PipelineOverview } from "@/components/pipeline/PipelineOverview";
import { BOARD_TABS, inSegment, inTab, SEGMENTS, type BoardTab, type Segment } from "@/lib/board";
import { ProspectImport } from "@/components/pipeline/ProspectImport";
import { QuickAddLead } from "@/components/pipeline/QuickAddLead";
import { pipelineToday } from "@/lib/pipeline";
import { PROSPECT_PRIORITIES } from "@/lib/prospects";
import { EmptyState } from "@/components/ui/EmptyState";
import { localDay } from "@/lib/today";
import { CHANNEL_LABELS, CHANNELS } from "@/lib/types";

export const dynamic = "force-dynamic";

type Filters = { kanaal?: string; branche?: string; prio?: string; vandaag?: string; tab?: string; systeem?: string; kaart?: string };
const KEYS = ["kanaal", "branche", "prio", "vandaag", "tab", "systeem"] as const;

export default async function PipelinePage({ searchParams }: { searchParams: Promise<Filters> }) {
  const filters = await searchParams;
  const { kanaal, branche, prio, vandaag } = filters;
  const tab: BoardTab = (BOARD_TABS as readonly string[]).includes(filters.tab ?? "") ? (filters.tab as BoardTab) : "bord";
  const segment: Segment = (SEGMENTS as readonly string[]).includes(filters.systeem ?? "") ? (filters.systeem as Segment) : "alle";
  const data = await getDashboardData(await getRepo());
  const contacts = new Map(data.contacts.map((c) => [c.id, c]));
  const industries = [...new Set(data.contacts.map((c) => c.industry).filter(Boolean))] as string[];
  const today = pipelineToday(data.deals, new Date());
  const todayIds = new Set((vandaag === "gewonnen" ? today.won : today.added).map((d) => d.id));
  const priorities = PROSPECT_PRIORITIES.filter((p) => data.contacts.some((c) => c.priority === p));
  const deals = data.deals.filter((d) => {
    const c = contacts.get(d.contact_id);
    return (!kanaal || c?.source_channel === kanaal) && (!branche || c?.industry === branche)
      && (!prio || c?.priority === prio) && (!vandaag || todayIds.has(d.id));
  });
  const segmented = deals.filter((d) => inSegment(d, segment));
  const board = (d: (typeof deals)[number]) => ({ stage: d.stage, wait: d.wait, outstanding_cents: d.money.outstanding.cents, received_cents: d.money.received.cents, contact_booking_system: d.contact_booking_system });
  const shown = segmented.filter((d) => inTab(board(d), tab))
    .sort((a, b) => (tab === "wacht" ? (b.wait?.days ?? 0) - (a.wait?.days ?? 0) : 0));
  const go = (patch: { tab?: BoardTab; systeem?: Segment }) => {
    const p = new URLSearchParams();
    const next: Filters = { ...filters, ...patch };
    if ("tab" in patch && !patch.tab) delete next.tab;
    if ("systeem" in patch && !patch.systeem) delete next.systeem;
    for (const key of KEYS) if (next[key]) p.set(key, next[key]!);
    return `/pipeline${p.size ? `?${p}` : ""}`;
  };
  const href = (k: (typeof KEYS)[number], v?: string) => {
    const p = new URLSearchParams();
    const next: Filters = { ...filters, [k]: v };
    for (const key of KEYS) if (next[key]) p.set(key, next[key]!);
    return `/pipeline${p.size ? `?${p}` : ""}`;
  };
  const pill = (active: boolean) => `chip${active ? " chip-on" : ""}`;
  const focus = filters.kaart ? data.deals.find((d) => d.id === filters.kaart) : undefined;

  if (filters.kaart) {
    return (
      <div className="space-y-4" data-testid="pipeline-focus">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="large-title break-words">{focus ? focus.contact_name : "Kaart niet gevonden"}</h1>
          <nav className="flex flex-wrap gap-2" aria-label="Terug naar overzicht">
            <Link href="/vandaag#werkvoorraad" className="chip min-h-9">← Werkvoorraad</Link>
            <Link href="/pipeline" className="chip min-h-9">Hele pipeline</Link>
          </nav>
        </header>
        {focus ? <FocusCard deal={focus} today={localDay(new Date())} />
          : <p className="card text-sm text-muted">Deze deal bestaat niet (meer) in deze werkruimte.</p>}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex items-end justify-between gap-3">
        <h1 className="large-title">Pipeline</h1>
        <QuickAddLead />
      </header>
      <section className="-mt-3 flex flex-wrap gap-2" aria-label="Vandaag in de pipeline">
        <Link href={href("vandaag", vandaag === "nieuw" ? undefined : "nieuw")} className={pill(vandaag === "nieuw")} data-testid="vandaag-toegevoegd">
          Vandaag toegevoegd: {today.added.length}
        </Link>
        <Link href={href("vandaag", vandaag === "gewonnen" ? undefined : "gewonnen")} className={pill(vandaag === "gewonnen")} data-testid="vandaag-gewonnen">
          Vandaag gewonnen: {today.won.length}
        </Link>
      </section>
      <ProspectImport />
      {data.deals.length === 0 ? (
        <EmptyState title="Nog geen leads">
          <QuickAddLead label="Eerste lead toevoegen" />
        </EmptyState>
      ) : (
        <>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0" aria-label="Filters">
            <Link href={href("kanaal")} className={pill(!kanaal)}>Alle kanalen</Link>
            {CHANNELS.map((c) => (
              <Link key={c} href={href("kanaal", c)} className={pill(kanaal === c)}>{CHANNEL_LABELS[c]}</Link>
            ))}
            {priorities.map((p) => (
              <Link key={p} href={href("prio", prio === p ? undefined : p)} className={pill(prio === p)}>Prio {p}</Link>
            ))}
            {industries.map((i) => (
              <Link key={i} href={href("branche", branche === i ? undefined : i)} className={pill(branche === i)}>{i}</Link>
            ))}
          </div>
          <PipelineOverview deals={segmented} allDeals={deals} rates={data.rates} tab={tab} segment={segment} href={go} />
          {tab === "bord"
            ? <Kanban deals={segmented} today={localDay(new Date())} />
            : <DealGrid deals={shown} today={localDay(new Date())} tab={tab} />}
        </>
      )}
    </div>
  );
}
