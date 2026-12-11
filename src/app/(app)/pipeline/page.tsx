import Link from "next/link";
import { getRepo } from "@/data";
import { getDashboardData } from "@/data/service";
import { Kanban } from "@/components/pipeline/Kanban";
import { ProspectImport } from "@/components/pipeline/ProspectImport";
import { QuickAddLead } from "@/components/pipeline/QuickAddLead";
import { pipelineToday } from "@/lib/pipeline";
import { PROSPECT_PRIORITIES } from "@/lib/prospects";
import { EmptyState } from "@/components/ui/EmptyState";
import { localDay } from "@/lib/today";
import { CHANNEL_LABELS, CHANNELS } from "@/lib/types";

export const dynamic = "force-dynamic";

type Filters = { kanaal?: string; branche?: string; prio?: string; vandaag?: string };
const KEYS = ["kanaal", "branche", "prio", "vandaag"] as const;

export default async function PipelinePage({ searchParams }: { searchParams: Promise<Filters> }) {
  const filters = await searchParams;
  const { kanaal, branche, prio, vandaag } = filters;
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
  const href = (k: (typeof KEYS)[number], v?: string) => {
    const p = new URLSearchParams();
    const next: Filters = { ...filters, [k]: v };
    for (const key of KEYS) if (next[key]) p.set(key, next[key]!);
    return `/pipeline${p.size ? `?${p}` : ""}`;
  };
  const pill = (active: boolean) => `pill ${active ? "bg-navy! text-white!" : ""}`;

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Pipeline</h1>
        <QuickAddLead />
      </header>
      <section className="flex flex-wrap gap-2 text-sm" aria-label="Vandaag in de pipeline">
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
          <div className="flex flex-wrap gap-2 text-sm">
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
          <Kanban deals={deals} today={localDay(new Date())} />
        </>
      )}
    </div>
  );
}
