import Link from "next/link";
import { SectionNav } from "@/components/ui/SectionNav";
import { EmptyState } from "@/components/ui/EmptyState";
import { customerHref } from "@/lib/customer-dossier";
import { getRepo } from "@/data";

export const dynamic = "force-dynamic";

export default async function KlantenPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const raw = (await searchParams).q;
  const query = typeof raw === "string" ? raw.trim().slice(0, 120) : "";
  const contacts = await (await getRepo()).list("contacts");
  const found = contacts
    .filter(contact => [contact.name, contact.company, contact.industry].some(value => value?.toLocaleLowerCase("nl").includes(query.toLocaleLowerCase("nl"))))
    .sort((a, b) => (a.company || a.name).localeCompare(b.company || b.name, "nl"));
  return <div className="space-y-4">
    <header><h1 className="large-title">Klanten</h1></header>
    <SectionNav section="Verkoop" />
    <form className="card flex flex-wrap items-end gap-2" action="/klanten">
      <label className="min-w-0 flex-1 text-sm">Klant zoeken
        <input name="q" type="search" maxLength={120} defaultValue={query} className="input mt-1" />
      </label>
      <button className="btn-primary">Zoeken</button>
      {query && <Link href="/klanten" className="btn-ghost">Zoekfilter wissen</Link>}
    </form>
    {!found.length ? <EmptyState title={query ? "Geen klanten gevonden" : "Nog geen klantdossiers"} /> : (
      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {found.map(contact => <li key={contact.id} className="min-w-0">
          <Link href={customerHref(contact.id)} className="card block h-full hover:border-accent/40">
            <span className="block break-words font-semibold">{contact.company || contact.name}</span>
            {contact.company && contact.company !== contact.name && <span className="block break-words text-sm text-muted">{contact.name}</span>}
            {contact.industry && <span className="block break-words text-sm text-muted">{contact.industry}</span>}
          </Link>
        </li>)}
      </ul>
    )}
  </div>;
}
