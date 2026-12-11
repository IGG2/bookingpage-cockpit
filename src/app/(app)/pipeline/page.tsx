import Link from "next/link";
import { getRepo } from "@/data";
import { getDashboardData } from "@/data/service";
import { Kanban } from "@/components/pipeline/Kanban";
import { QuickAddLead } from "@/components/pipeline/QuickAddLead";
import { EmptyState } from "@/components/ui/EmptyState";
import { localDay } from "@/lib/today";
import { CHANNEL_LABELS, CHANNELS } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function PipelinePage({ searchParams }: { searchParams: Promise<{ kanaal?: string; branche?: string }> }) {
  const { kanaal, branche } = await searchParams;
  const data = await getDashboardData(await getRepo());
  const contacts = new Map(data.contacts.map((c) => [c.id, c]));
  const industries = [...new Set(data.contacts.map((c) => c.industry).filter(Boolean))] as string[];
  const deals = data.deals.filter((d) => {
    const c = contacts.get(d.contact_id);
    return (!kanaal || c?.source_channel === kanaal) && (!branche || c?.industry === branche);
  });
  const href = (k: "kanaal" | "branche", v?: string) => {
    const p = new URLSearchParams();
    const next = { kanaal, branche, [k]: v };
    if (next.kanaal) p.set("kanaal", next.kanaal);
    if (next.branche) p.set("branche", next.branche);
    return `/pipeline${p.size ? `?${p}` : ""}`;
  };
  const pill = (active: boolean) => `pill ${active ? "bg-navy! text-white!" : ""}`;

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Pipeline</h1>
        <QuickAddLead />
      </header>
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
