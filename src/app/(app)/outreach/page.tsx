import { SectionNav } from "@/components/ui/SectionNav";
import Link from "next/link";
import { formatInTimeZone } from "date-fns-tz";
import { getRepo } from "@/data";
import { getDashboardData } from "@/data/service";
import { LogTouchpoint } from "@/components/outreach/LogTouchpoint";
import { dealTarget, type MomentTarget } from "@/lib/contact-moment";
import { EmptyState } from "@/components/ui/EmptyState";
import { responseRateByChannel } from "@/lib/outreach";
import { TZ } from "@/lib/today";
import { CHANNEL_LABELS, CHANNELS } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function OutreachPage() {
  const data = await getDashboardData(await getRepo());
  const names = new Map(data.contacts.map((c) => [c.id, c.name]));
  const rates = responseRateByChannel(data.touchpoints);
  // Per contact de meest recente open deal: daarvoor bevestig je in het venster fase en vervolgactie.
  const openDeal = new Map<string, (typeof data.deals)[number]>();
  for (const d of [...data.deals].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    if (d.stage !== "gewonnen" && d.stage !== "verloren") openDeal.set(d.contact_id, d);
  }
  const targets: MomentTarget[] = data.contacts.map((c) => {
    const d = openDeal.get(c.id);
    return d ? dealTarget(d) : { contactId: c.id, name: c.name, deal: null };
  });
  const recent = [...data.touchpoints].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 50);

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="large-title">Outreach</h1>
        <div className="flex flex-wrap gap-2">
          <Link href="/outreach/agent" className="btn-ghost">AI-opvolgagent</Link>
          <LogTouchpoint targets={targets} />
        </div>
      </header>
      <SectionNav section="Verkoop" />
      {data.contacts.length === 0 ? (
        <EmptyState title="Nog geen contacten. Voeg eerst een lead toe in de Pipeline." />
      ) : (
        <>
          <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {CHANNELS.filter((c) => rates[c].sent > 0 || ["whatsapp", "instagram", "facebook", "tiktok"].includes(c)).map((c) => (
              <div key={c} className="card" data-testid={`rate-${c}`}>
                <div className="text-xs text-muted">{CHANNEL_LABELS[c]}</div>
                <div className="text-2xl font-semibold">{Math.round(rates[c].rate * 100)}%</div>
                <div className="text-xs text-muted">{rates[c].replied} reacties op {rates[c].sent} berichten</div>
              </div>
            ))}
          </section>
          <section className="card" data-testid="touchpoints">
            <h2 className="card-title">Laatste contactmomenten</h2>
            {recent.length === 0 ? <p className="text-sm text-muted">Nog niets gelogd.</p> : (
              <ul className="divide-y divide-line text-sm">
                {recent.map((t) => (
                  <li key={t.id} className="py-2 flex justify-between gap-3">
                    <span><span className="font-medium">{names.get(t.contact_id)}</span> · {CHANNEL_LABELS[t.channel]} · {t.direction === "uit" ? "uitgaand" : "inkomend"}
                      {t.note && <span className="text-muted"> — {t.note}</span>}</span>
                    <span className="text-muted whitespace-nowrap">{t.replied && "✓ reactie · "}{formatInTimeZone(new Date(t.at), TZ, "dd-MM HH:mm")}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
