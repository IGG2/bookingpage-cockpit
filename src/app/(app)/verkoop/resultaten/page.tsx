import { SectionNav } from "@/components/ui/SectionNav";
import { getRepo } from "@/data";
import { loadPitchDeliveries } from "@/data/outreach-agent";
import { pitchFunnel } from "@/lib/sales";
import { CHANNEL_LABELS, CHANNELS, type Channel } from "@/lib/types";

export const dynamic = "force-dynamic";

const steps = [
  ["delivered", "Bezorgd"], ["positive", "Positieve reactie"],
  ["booked", "Demo geboekt"], ["won", "Klant geworden"],
] as const;

export default async function SalesResultsPage() {
  const repo = await getRepo();
  const [deliveries, touches, deals, contacts] = await Promise.all([
    loadPitchDeliveries(), repo.list("touchpoints"), repo.list("deals"), repo.list("contacts"),
  ]);
  const { totals, groups } = pitchFunnel(deliveries, touches, deals, contacts);
  return (
    <div className="space-y-4">
      <h1 className="large-title">Pitchresultaten</h1>
      <SectionNav section="Verkoop" />
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Pitchfunnel">
        {steps.map(([key, label]) => <div key={key} className="card">
          <h2 className="text-sm text-muted">{label}</h2>
          <p className="text-2xl font-semibold tabular-nums">{totals[key]}</p>
          {key !== "delivered" && totals.delivered > 0 && <p className="text-xs text-muted">{Math.round(100 * totals[key] / totals.delivered)}% van bezorgd</p>}
        </div>)}
      </section>
      <p className="text-sm text-muted">Cijfers volgen bezorgde eerste pitches. Interesse en prijsvragen tellen mee als positieve reactie. Boekingen worden op de klantkaart vastgelegd.</p>
      {groups.length === 0 ? <p className="card text-sm text-muted">Nog geen bezorgde eerste pitches.</p> :
        <section className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="card-title caption-top text-left">Resultaten per branche, bron en pitchvariant</caption>
            <thead><tr className="border-b border-line">
              <th className="pr-3 py-2">Branche</th><th className="pr-3">Bron</th><th className="pr-3">Pitchvariant</th>
              {steps.map(([key, label]) => <th key={key} className="px-2">{label}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-line">{groups.map((group) => <tr key={JSON.stringify([group.branch, group.source, group.variant])}>
              <th scope="row" className="py-2 pr-3 font-medium">{group.branch}</th>
              <td className="pr-3">{CHANNELS.includes(group.source as Channel) ? CHANNEL_LABELS[group.source as Channel] : group.source}</td>
              <td className="pr-3">{group.variant}</td>
              {steps.map(([key]) => <td key={key} className="px-2 tabular-nums">{group[key]}</td>)}
            </tr>)}</tbody>
          </table>
        </section>}
    </div>
  );
}
