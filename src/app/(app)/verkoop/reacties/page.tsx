import Link from "next/link";
import { replySuggestion } from "@/lib/sales-command";
import { formatInTimeZone } from "date-fns-tz";
import { ResponseForm } from "@/components/outreach/SalesForms";
import { SectionNav } from "@/components/ui/SectionNav";
import { getRepo } from "@/data";
import { OPEN_SALES_STAGES, SALES_OUTCOMES, SALES_OUTCOME_LABELS } from "@/lib/sales";
import { dealHref, TZ } from "@/lib/today";
import { CHANNEL_LABELS } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function SalesInboxPage({ searchParams }: { searchParams: Promise<{ label?: string }> }) {
  const { label } = await searchParams;
  const selection = SALES_OUTCOMES.find((value) => value === label) ?? (label === "alle" ? "alle" : "nieuw");
  const repo = await getRepo();
  const [contacts, touches, deals] = await Promise.all([repo.list("contacts"), repo.list("touchpoints"), repo.list("deals")]);
  const names = new Map(contacts.map((c) => [c.id, c.name]));
  const open = new Map<string, string>();
  for (const d of [...deals].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    if (OPEN_SALES_STAGES.has(d.stage)) open.set(d.contact_id, d.id);
  }
  const responses = touches.filter((t) => t.direction === "in").sort((a, b) => b.at.localeCompare(a.at));
  const matches = (value: string, outcome: (typeof responses)[number]["sales_outcome"]) => value === "alle" || (value === "nieuw" ? !outcome : outcome === value);
  const options = [{ value: "nieuw", label: "Te beoordelen" }, { value: "alle", label: "Alle reacties" },
    ...SALES_OUTCOMES.map((value) => ({ value, label: SALES_OUTCOME_LABELS[value] }))];
  const shown = responses.filter((t) => matches(selection, t.sales_outcome));
  if(selection==="nieuw") shown.sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));

  return (
    <div className="space-y-4">
      <h1 className="large-title">Reactie-inbox</h1>
      <SectionNav section="Verkoop" />
      <nav className="flex flex-wrap gap-2" aria-label="Reacties filteren">
        {options.map(({ value, label: name }) => <Link key={value} href={`/verkoop/reacties?label=${value}`} aria-current={selection === value ? "page" : undefined} className="chip">
          {name} · {responses.filter((t) => matches(value, t.sales_outcome)).length}
        </Link>)}
      </nav>
      <p className="text-sm text-muted">WhatsApp-reacties stoppen de lopende reeks. Gebruik het reactielabel en zet een volgende actie op de klantkaart.</p>
      {shown.length > 0 ? <ul className="grid gap-3 md:grid-cols-2">
        {shown.map((t) => {
          const id = t.deal_id ?? open.get(t.contact_id);
          const suggestion = !t.sales_outcome ? replySuggestion(t.note) : null;
          return <li key={t.id} className="card space-y-2 text-sm">
            <p className="font-semibold">{id ? <Link className="text-accent" href={dealHref(id)}>{names.get(t.contact_id) ?? "Contact"}</Link> : names.get(t.contact_id) ?? "Contact"}</p>
            <p className="text-xs text-muted">{CHANNEL_LABELS[t.channel]} · {formatInTimeZone(new Date(t.at), TZ, "dd-MM HH:mm")}</p>
            {t.note && <p className="break-words">{t.note}</p>}
            {suggestion && <div data-testid="reactie-voorstel" className="rounded-xl bg-bg p-3 space-y-1">
              <p className={`font-medium ${suggestion.stop?"text-danger":""}`}>{suggestion.outcome ? `Voorstel: ${SALES_OUTCOME_LABELS[suggestion.outcome]}` : "Handmatige beoordeling"}</p>
              <p className="text-xs text-muted">{suggestion.action} Alleen een voorstel; niets wordt automatisch opgeslagen of verzonden.</p>
            </div>}
            <ResponseForm touch={t} suggestion={suggestion?.outcome}/>
          </li>;
        })}
      </ul> : <p className="card text-sm text-muted">Geen reacties in deze selectie.</p>}
    </div>
  );
}
